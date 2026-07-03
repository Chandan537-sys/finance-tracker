import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/transactions — Fetch all transactions for the logged-in user
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const transactions = await prisma.transaction.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' },
      select: { id: true, merchant: true, amount: true, category: true, timestamp: true },
    });

    return NextResponse.json({ transactions });
  } catch (error) {
    console.error('[GET TRANSACTIONS]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/transactions — Add a new transaction for the logged-in user
export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { title, amount, category, date } = await req.json();

    if (!title?.trim() || !amount || parseFloat(amount) <= 0 || !category) {
      return NextResponse.json({ error: 'Invalid transaction data' }, { status: 400 });
    }

    const transaction = await prisma.transaction.create({
      data: {
        userId,
        merchant: title.trim(),
        amount: parseFloat(amount),
        category,
        timestamp: date ? new Date(date) : new Date(),
        type: 'DEBIT',
      },
      // Only return what the client needs — avoids sending rawEmail etc.
      select: { id: true, merchant: true, amount: true, category: true, timestamp: true },
    });

    return NextResponse.json({ transaction }, { status: 201 });
  } catch (error) {
    console.error('[POST TRANSACTION]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
