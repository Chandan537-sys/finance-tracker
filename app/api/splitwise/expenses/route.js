import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// POST: Add shared expense to group
export async function POST(req) {
  try {
    const { userId: currentUserId } = await auth();
    if (!currentUserId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { groupId, description, totalAmount, paidById, splitMethod, selectedMemberIds } = await req.json();

    if (!groupId || !description?.trim() || !totalAmount || parseFloat(totalAmount) <= 0 || !paidById || !splitMethod) {
      return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
    }

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          where: { inviteStatus: 'ACCEPTED' },
          select: { userId: true }
        }
      }
    });

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    // Verify creator/paidBy belongs to group
    const isMember = group.members.some(m => m.userId === currentUserId);
    if (!isMember) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let targetUserIds = [];
    if (splitMethod === 'ALL') {
      targetUserIds = group.members.map(m => m.userId);
    } else if (splitMethod === 'SELECTED') {
      if (!Array.isArray(selectedMemberIds) || selectedMemberIds.length === 0) {
        return NextResponse.json({ error: 'No members selected for split' }, { status: 400 });
      }
      // Ensure all selected user IDs are actual accepted members of the group
      const acceptedUserIds = group.members.map(m => m.userId);
      const invalidSelection = selectedMemberIds.some(id => !acceptedUserIds.includes(id));
      if (invalidSelection) {
        return NextResponse.json({ error: 'One or more selected members are not in the group' }, { status: 400 });
      }
      targetUserIds = selectedMemberIds;
    } else {
      return NextResponse.json({ error: 'Invalid split method' }, { status: 400 });
    }

    const amountOwed = parseFloat((totalAmount / targetUserIds.length).toFixed(2));

    const result = await prisma.$transaction(async (tx) => {
      const expense = await tx.sharedExpense.create({
        data: {
          groupId,
          description: description.trim(),
          totalAmount: parseFloat(totalAmount),
          paidById,
        }
      });

      const splits = await Promise.all(
        targetUserIds.map(uId =>
          tx.expenseSplit.create({
            data: {
              sharedExpenseId: expense.id,
              userId: uId,
              amountOwed
            }
          })
        )
      );

      return { expense, splits };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('[POST EXPENSE]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
