import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// POST: Join group via invite code
export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { inviteCode } = await req.json();
    if (!inviteCode?.trim()) {
      return NextResponse.json({ error: 'Invite code is required' }, { status: 400 });
    }

    const group = await prisma.group.findUnique({
      where: { inviteCode: inviteCode.trim().toUpperCase() },
      include: { members: true }
    });

    if (!group) {
      return NextResponse.json({ error: 'Group with this invite code was not found.' }, { status: 404 });
    }

    const existingMember = group.members.find(m => m.userId === userId);
    if (existingMember) {
      if (existingMember.inviteStatus === 'ACCEPTED') {
        return NextResponse.json({
          message: 'You are already a member of this group.',
          groupId: group.id
        });
      } else {
        // Upgrade from PENDING or LEFT to ACCEPTED
        await prisma.groupMember.update({
          where: { id: existingMember.id },
          data: { inviteStatus: 'ACCEPTED' }
        });
        return NextResponse.json({
          message: 'Successfully rejoined the group!',
          groupId: group.id
        });
      }
    }

    // Create accepted membership
    await prisma.groupMember.create({
      data: {
        groupId: group.id,
        userId,
        inviteStatus: 'ACCEPTED'
      }
    });

    return NextResponse.json({
      message: 'Successfully joined the group!',
      groupId: group.id
    });
  } catch (error) {
    console.error('[POST JOIN]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
