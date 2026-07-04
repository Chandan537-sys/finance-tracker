import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: Fetch pending invitations for the logged-in user
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const pendingMemberships = await prisma.groupMember.findMany({
      where: { userId, inviteStatus: 'PENDING' },
      include: {
        group: {
          select: {
            id: true,
            name: true,
            category: true,
            startDate: true,
            endDate: true,
          }
        }
      }
    });

    const invites = pendingMemberships.map(m => m.group);
    return NextResponse.json({ invites });
  } catch (error) {
    console.error('[GET INVITES]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST: Invite a user by email to a group
export async function POST(req) {
  try {
    const { userId: currentUserId } = await auth();
    if (!currentUserId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { groupId, email } = await req.json();
    if (!groupId || !email?.trim()) {
      return NextResponse.json({ error: 'Group ID and email are required' }, { status: 400 });
    }

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: { members: true }
    });

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    // Check if the current user is an accepted member of the group
    const isMember = group.members.some(m => m.userId === currentUserId && m.inviteStatus === 'ACCEPTED');
    if (!isMember) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Look up user by email
    const invitedUser = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() }
    });

    if (!invitedUser) {
      // Return a flag indicating the user does not exist, plus the group invite code
      return NextResponse.json({
        userExists: false,
        inviteCode: group.inviteCode,
        message: 'Email not registered. Share the invite code instead.'
      });
    }

    // Check if already a member, pending, or left
    const existingMember = group.members.find(m => m.userId === invitedUser.id);
    if (existingMember) {
      if (existingMember.inviteStatus === 'ACCEPTED') {
        return NextResponse.json({
          userExists: true,
          alreadyMember: true,
          message: 'User is already an active member.'
        });
      }
      if (existingMember.inviteStatus === 'PENDING') {
        return NextResponse.json({
          userExists: true,
          alreadyMember: true,
          message: 'Invitation is already pending.'
        });
      }

      // If they left, we can re-invite them by updating their status to PENDING
      if (existingMember.inviteStatus === 'LEFT') {
        await prisma.groupMember.update({
          where: { id: existingMember.id },
          data: { inviteStatus: 'PENDING' }
        });
        
        return NextResponse.json({
          userExists: true,
          alreadyMember: false,
          message: 'Re-invitation sent successfully!'
        });
      }
    }

    // Create pending member invitation
    await prisma.groupMember.create({
      data: {
        groupId,
        userId: invitedUser.id,
        inviteStatus: 'PENDING'
      }
    });

    return NextResponse.json({
      userExists: true,
      alreadyMember: false,
      message: 'Invitation sent successfully!'
    });
  } catch (error) {
    console.error('[POST INVITE]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PATCH: Accept or Reject an invitation
export async function PATCH(req) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { groupId, action } = await req.json();
    if (!groupId || !['ACCEPT', 'REJECT'].includes(action)) {
      return NextResponse.json({ error: 'Group ID and valid action (ACCEPT/REJECT) are required' }, { status: 400 });
    }

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    if (action === 'ACCEPT') {
      await prisma.groupMember.update({
        where: { id: membership.id },
        data: { inviteStatus: 'ACCEPTED' }
      });
      return NextResponse.json({ message: 'Invitation accepted!' });
    } else {
      await prisma.groupMember.delete({
        where: { id: membership.id }
      });
      return NextResponse.json({ message: 'Invitation rejected.' });
    }
  } catch (error) {
    console.error('[PATCH INVITE]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
