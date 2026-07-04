import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateGroupBalances } from '@/lib/calculateGroupBalances';

export async function POST(req, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { groupId } = await params;

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId,
        },
      },
    });

    if (!membership) {
      return NextResponse.json({ error: 'Not a member of this group' }, { status: 404 });
    }

    if (membership.inviteStatus === 'LEFT') {
      return NextResponse.json({ error: 'You have already left this group' }, { status: 400 });
    }

    // Validate that the user has no outstanding debts to pay
    const { debts } = await calculateGroupBalances(groupId);
    const userDebts = debts.filter(d => d.fromId === userId);
    
    if (userDebts.length > 0) {
      return NextResponse.json({ 
        error: 'Cannot leave the group with outstanding debts.',
        debts: userDebts
      }, { status: 400 });
    }

    // Update status to LEFT
    await prisma.groupMember.update({
      where: { id: membership.id },
      data: { inviteStatus: 'LEFT' },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[LEAVE GROUP]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
