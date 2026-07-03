import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateGroupBalances } from '@/lib/calculateGroupBalances';

// GET: Fetch entire details, expenses, settlements, and calculated balances for a group
export async function GET(req, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { groupId } = await params;
    if (!groupId) {
      return NextResponse.json({ error: 'Group ID is required' }, { status: 400 });
    }

    // Verify group exists and user is an accepted member
    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership || membership.inviteStatus !== 'ACCEPTED') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Query group details, members, expenses, and settlements
    const [group, expenses, settlements, balanceData] = await Promise.all([
      prisma.group.findUnique({
        where: { id: groupId },
        include: {
          members: {
            include: {
              user: {
                select: { id: true, email: true }
              }
            }
          }
        }
      }),
      prisma.sharedExpense.findMany({
        where: { groupId },
        orderBy: { date: 'desc' },
        include: {
          paidBy: {
            select: { id: true, email: true }
          },
          splits: {
            include: {
              user: {
                select: { id: true, email: true }
              }
            }
          }
        }
      }),
      prisma.settlement.findMany({
        where: { groupId },
        orderBy: { date: 'desc' },
        include: {
          paidBy: {
            select: { id: true, email: true }
          },
          paidTo: {
            select: { id: true, email: true }
          }
        }
      }),
      calculateGroupBalances(groupId)
    ]);

    return NextResponse.json({
      group,
      expenses,
      settlements,
      balances: balanceData.members,
      debts: balanceData.debts
    });
  } catch (error) {
    console.error('[GET GROUP DETAIL]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
