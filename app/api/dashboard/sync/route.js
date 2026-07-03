import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [dbUser, rawTransactions] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { currentBalance: true },
      }),
      prisma.transaction.findMany({
        where: { userId },
        orderBy: { timestamp: 'desc' },
        select: {
          id: true,
          merchant: true,
          amount: true,
          type: true,
          category: true,
          timestamp: true,
          senderOrReceiver: true,
        },
      }),
    ]);

    const transactions = rawTransactions.map((tx) => ({
      id: tx.id,
      title: tx.merchant ?? tx.senderOrReceiver ?? 'Unnamed',
      amount: tx.amount,
      type: tx.type,
      category: tx.category ?? 'Uncategorized',
      date: tx.timestamp.toISOString(),
    }));

    return NextResponse.json({
      currentBalance: dbUser?.currentBalance ?? 0,
      transactions,
    });
  } catch (error) {
    console.error('[DASHBOARD SYNC]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
