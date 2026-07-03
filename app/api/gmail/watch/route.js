import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getGoogleAccessToken } from '@/lib/getGoogleToken';
import { google } from 'googleapis';

/**
 * POST /api/gmail/watch
 *
 * Saves onboarding data and (optionally) registers Gmail push notifications.
 * The DB save always succeeds. Gmail watch is attempted but non-blocking —
 * if the Google OAuth token is missing, a partial success is returned so the
 * user can still complete onboarding and retry Gmail watch later.
 */
export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // ── 1. Parse & validate ───────────────────────────────────────────────────
    const body = await req.json();
    const { initial_balance, bank_keywords, consent_given } = body;

    if (!consent_given) {
      return NextResponse.json(
        { error: 'Gmail read access consent is required to enable auto-tracking.' },
        { status: 400 },
      );
    }

    const balanceValue = parseFloat(initial_balance);
    if (isNaN(balanceValue) || balanceValue < 0) {
      return NextResponse.json({ error: 'Invalid initial balance value.' }, { status: 400 });
    }

    // Normalise keywords: trim, filter empties, uppercase
    const rawKeywords = Array.isArray(bank_keywords) ? bank_keywords : String(bank_keywords ?? '').split(',');
    const keywords = rawKeywords.map((k) => k.trim().toUpperCase()).filter(Boolean);

    // ── 2. Always save onboarding data first ─────────────────────────────────
    await prisma.user.upsert({
      where: { id: userId },
      update: {
        initialBalance: balanceValue,
        currentBalance: balanceValue,
        bankKeywords: keywords,
        consentGiven: true,
      },
      create: {
        id: userId,
        email: '',
        initialBalance: balanceValue,
        currentBalance: balanceValue,
        bankKeywords: keywords,
        consentGiven: true,
      },
    });

    // ── 3. Attempt Gmail watch (non-blocking) ─────────────────────────────────
    let gmailWatchError = null;
    let historyId = null;
    let expiration = null;

    try {
      const { accessToken, error: tokenError } = await getGoogleAccessToken(userId);

      if (tokenError || !accessToken) {
        // Token not available — likely scope not configured in Clerk yet
        gmailWatchError =
          'Gmail access token not found. ' +
          'Please sign out and sign back in with Google to grant Gmail read access. ' +
          'Your account settings have been saved.';
      } else {
        const oauth2Client = new google.auth.OAuth2(
          process.env.GOOGLE_CLIENT_ID,
          process.env.GOOGLE_CLIENT_SECRET,
        );
        oauth2Client.setCredentials({ access_token: accessToken });

        const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
        const watchResponse = await gmail.users.watch({
          userId: 'me',
          requestBody: {
            topicName: process.env.GMAIL_PUBSUB_TOPIC,
            labelIds: ['INBOX'],
          },
        });

        historyId = watchResponse.data.historyId;
        expiration = watchResponse.data.expiration;

        await prisma.user.update({
          where: { id: userId },
          data: { lastHistoryId: String(historyId) },
        });

        console.log(`[gmail/watch] ✅ Registered userId=${userId}, historyId=${historyId}`);
      }
    } catch (watchErr) {
      gmailWatchError =
        watchErr?.message ?? 'Gmail watch setup failed — your settings were saved and you can retry later.';
      console.error('[gmail/watch] Watch error (non-fatal):', watchErr?.message);
    }

    // ── 4. Return success (with optional gmail warning) ───────────────────────
    return NextResponse.json({
      success: true,
      gmailWatchError,   // null = fully set up | string = warning only
      historyId,
      expiration: expiration ? new Date(parseInt(expiration, 10)).toISOString() : null,
    });
  } catch (err) {
    console.error('[gmail/watch] Fatal error:', err?.message ?? err);
    return NextResponse.json(
      { error: `Setup failed: ${err?.message ?? 'Unknown error'}` },
      { status: 500 },
    );
  }
}
