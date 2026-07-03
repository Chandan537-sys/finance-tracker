import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getGoogleAccessToken } from '@/lib/getGoogleToken';
import { parseEmailTransaction } from '@/lib/parseEmailTransaction';
import { google } from 'googleapis';

// Disable body parsing size limit for raw Pub/Sub payloads
export const maxDuration = 30;

/**
 * POST /api/webhooks/gmail
 *
 * Receives push notifications from GCP Pub/Sub when a new Gmail message arrives.
 *
 * Pub/Sub payload structure:
 * {
 *   "message": {
 *     "data": "<base64-encoded JSON>",   // { emailAddress, historyId }
 *     "messageId": "...",
 *     "publishTime": "..."
 *   },
 *   "subscription": "projects/.../subscriptions/..."
 * }
 */
export async function POST(req) {
  try {
    const body = await req.json();

    // ── 1. Decode Pub/Sub message ─────────────────────────────────────────────
    const encodedData = body?.message?.data;
    if (!encodedData) {
      console.warn('[webhook/gmail] No message data in payload — returning 204');
      return new NextResponse(null, { status: 204 }); // Acknowledge with no-content
    }

    let pubsubPayload;
    try {
      const decoded = Buffer.from(encodedData, 'base64').toString('utf8');
      pubsubPayload = JSON.parse(decoded);
    } catch {
      console.error('[webhook/gmail] Failed to decode Pub/Sub data');
      return new NextResponse(null, { status: 204 });
    }

    const { emailAddress, historyId } = pubsubPayload;
    if (!emailAddress || !historyId) {
      console.error('[webhook/gmail] Missing emailAddress or historyId', pubsubPayload);
      return new NextResponse(null, { status: 204 });
    }

    console.log(`[webhook/gmail] Received notification for ${emailAddress}, historyId=${historyId}`);

    // ── 2. Look up user in DB by email ────────────────────────────────────────
    const dbUser = await prisma.user.findFirst({
      where: {
        email: {
          equals: emailAddress,
          mode: 'insensitive',
        },
      },
      select: {
        id: true,
        email: true,
        bankKeywords: true,
        lastHistoryId: true,
        currentBalance: true,
        consentGiven: true,
      },
    });

    if (!dbUser) {
      console.warn(`[webhook/gmail] No user found for email: ${emailAddress}`);
      return new NextResponse(null, { status: 204 });
    }

    if (!dbUser.consentGiven) {
      console.warn(`[webhook/gmail] User ${dbUser.id} has not given consent — ignoring`);
      return new NextResponse(null, { status: 204 });
    }

    // ── 3. Get Google OAuth token via Clerk ───────────────────────────────────
    const { accessToken, error: tokenError } = await getGoogleAccessToken(dbUser.id);
    if (tokenError || !accessToken) {
      console.error(`[webhook/gmail] Token fetch failed for userId=${dbUser.id}: ${tokenError}`);
      return new NextResponse(null, { status: 204 }); // Ack anyway to prevent Pub/Sub retry storm
    }

    // ── 4. Set up Gmail client ────────────────────────────────────────────────
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
    );
    oauth2Client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    // Skip if we already processed this or a newer history event to prevent concurrent race condition duplicates
    if (dbUser.lastHistoryId && BigInt(dbUser.lastHistoryId) >= BigInt(historyId)) {
      console.log(`[webhook/gmail] historyId ${historyId} already processed (watermark: ${dbUser.lastHistoryId}) — skipping duplicate`);
      return new NextResponse(null, { status: 204 });
    }

    // ── 5. Fetch history since last known historyId ───────────────────────────
    const startHistoryId = dbUser.lastHistoryId ?? historyId;

    let historyPage;
    try {
      historyPage = await gmail.users.history.list({
        userId: 'me',
        startHistoryId,
        historyTypes: ['messageAdded'],
        labelId: 'INBOX',
      });
    } catch (histErr) {
      console.error('[webhook/gmail] history.list error:', histErr?.message);
      // If history is too old (410 Gone), reset and return
      if (histErr?.code === 410) {
        await prisma.user.update({
          where: { id: dbUser.id },
          data: { lastHistoryId: String(historyId) },
        });
      }
      return new NextResponse(null, { status: 204 });
    }

    const historyRecords = historyPage?.data?.history ?? [];

    // Collect unique message IDs added to INBOX
    const messageIds = new Set();
    for (const record of historyRecords) {
      for (const added of record.messagesAdded ?? []) {
        if (added.message?.id) messageIds.add(added.message.id);
      }
    }

    if (messageIds.size === 0) {
      console.log('[webhook/gmail] No new messages found in history');
      // Still update historyId to advance the watermark
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { lastHistoryId: String(historyId) },
      });
      return new NextResponse(null, { status: 204 });
    }

    // Immediately advance the watermark in the database before processing the messages
    // to block concurrent Pub/Sub retries from parsing the same history range.
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { lastHistoryId: String(historyId) },
    });

    console.log(`[webhook/gmail] Processing ${messageIds.size} new message(s)`);

    // ── 6. Fetch full message content + parse ─────────────────────────────────
    for (const msgId of messageIds) {
      try {
        const msgResponse = await gmail.users.messages.get({
          userId: 'me',
          id: msgId,
          format: 'full', // Includes full payload with MIME parts
        });

        const gmailMessage = msgResponse.data;
        const { ok, transaction, reason } = await parseEmailTransaction(
          gmailMessage,
          dbUser.bankKeywords,
        );

        if (!ok || !transaction) {
          console.log(`[webhook/gmail] Skipping message ${msgId}: ${reason}`);
          continue;
        }

        console.log(`[webhook/gmail] Parsed transaction:`, transaction);

        // Deduplicate: check if we already saved this Gmail message ID
        const existingTx = await prisma.transaction.findUnique({
          where: {
            id: msgId,
          },
        });
        if (existingTx) {
          console.log(
            `[webhook/gmail] Duplicate transaction detected for Gmail msgId=${msgId} — skipping duplicate insert`
          );
          continue;
        }

        // ── 7. Write transaction + update balance ─────────────────────────────
        const type = (transaction.type || 'DEBIT').toUpperCase();
        const amount = typeof transaction.amount === 'number' ? transaction.amount : parseFloat(transaction.amount || 0);
        const category = transaction.category || 'Uncategorized';
        const merchant = transaction.merchant || 'Unknown';
        const senderOrReceiver = transaction.senderOrReceiver || 'Unknown';

        const isCredit = type === 'CREDIT';
        let balanceUpdateData;
        if (transaction.balanceAfterTransaction !== null && typeof transaction.balanceAfterTransaction === 'number') {
          // If the mail contains the closing balance, use it directly to auto-correct any drift
          console.log(`[webhook/gmail] Correcting user balance to closing balance from email: ₹${transaction.balanceAfterTransaction}`);
          balanceUpdateData = {
            currentBalance: transaction.balanceAfterTransaction,
          };
        } else {
          if (isCredit) {
            // When amount is credited, just add it to the bank balance
            balanceUpdateData = {
              currentBalance: {
                increment: amount,
              },
            };
          } else {
            // When amount is debited, subtract it from the balance
            balanceUpdateData = {
              currentBalance: {
                decrement: amount,
              },
            };
          }
        }

        // Atomic balance update + transaction insert in a single DB transaction
        await prisma.$transaction([
          prisma.transaction.create({
            data: {
              id: msgId, // Use Gmail Message ID as Transaction ID
              userId: dbUser.id,
              amount: amount,
              type: type,
              merchant: merchant,
              senderOrReceiver: senderOrReceiver,
              rawEmail: transaction.raw_snippet,
              category: category,
              timestamp: new Date(transaction.date),
            },
          }),
          prisma.user.update({
            where: { id: dbUser.id },
            data: balanceUpdateData,
          }),
        ]);

        console.log(
          `[webhook/gmail] ✅ Saved: ${type} ₹${amount} for userId=${dbUser.id}`,
        );
      } catch (msgErr) {
        console.error(`[webhook/gmail] Error processing message ${msgId}:`, msgErr?.message);
        // Continue with next message even if one fails
      }
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error('[webhook/gmail] Unhandled error:', err?.message ?? err);
    // Always return 2xx to prevent Pub/Sub from retrying infinitely
    return new NextResponse(null, { status: 204 });
  }
}
