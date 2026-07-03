import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getGoogleAccessToken } from '@/lib/getGoogleToken';
import { google } from 'googleapis';

/**
 * POST /api/gmail/unwatch
 *
 * Stops Gmail push notifications for the authenticated user.
 * Call this when a user revokes consent or deletes their account.
 */
export async function POST() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { accessToken, error: tokenError } = await getGoogleAccessToken(userId);
    if (tokenError || !accessToken) {
      return NextResponse.json(
        { error: `Failed to retrieve Google token: ${tokenError}` },
        { status: 500 },
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
    );
    oauth2Client.setCredentials({ access_token: accessToken });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    await gmail.users.stop({ userId: 'me' });

    // Clear stored history ID
    await prisma.user.update({
      where: { id: userId },
      data: { lastHistoryId: null, consentGiven: false },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[gmail/unwatch] Error:', err?.message ?? err);
    return NextResponse.json(
      { error: `Failed to stop Gmail watch: ${err?.message ?? 'Unknown error'}` },
      { status: 500 },
    );
  }
}
