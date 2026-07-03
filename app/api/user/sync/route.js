import { auth, currentUser } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the full user object from Clerk to access email
    const clerkUser = await currentUser();
    const email = clerkUser?.emailAddresses?.[0]?.emailAddress;

    if (!email) {
      return NextResponse.json({ error: 'No email found for user' }, { status: 400 });
    }

    // Upsert: create if new, return existing record if already in DB
    const user = await prisma.user.upsert({
      where: { id: userId },
      update: {}, // Don't overwrite anything on existing users
      create: {
        id: userId,
        email: email,
        currentBalance: 0.0,
      },
    });

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error('[USER SYNC ERROR]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
