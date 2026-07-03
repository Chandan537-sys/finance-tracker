import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// POST: Settle up a debt
export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { groupId, paidById, paidToId, amount } = await req.json();

    if (!groupId || !paidById || !paidToId || !amount || parseFloat(amount) <= 0) {
      return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
    }

    // Verify both users are accepted members in the group
    const groupMembers = await prisma.groupMember.findMany({
      where: {
        groupId,
        userId: { in: [paidById, paidToId] },
        inviteStatus: 'ACCEPTED'
      }
    });

    if (groupMembers.length < 2 && paidById !== paidToId) {
      return NextResponse.json({ error: 'One or both users are not members of the group' }, { status: 400 });
    }

    const settlement = await prisma.settlement.create({
      data: {
        groupId,
        paidById,
        paidToId,
        amount: parseFloat(amount)
      }
    });

    return NextResponse.json({ settlement }, { status: 201 });
  } catch (error) {
    console.error('[POST SETTLEMENT]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
