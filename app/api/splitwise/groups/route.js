import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

// GET: Fetch groups user is a member of
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const memberships = await prisma.groupMember.findMany({
      where: { userId, inviteStatus: 'ACCEPTED' },
      include: {
        group: {
          include: {
            members: {
              include: {
                user: {
                  select: { id: true, email: true }
                }
              }
            }
          }
        }
      }
    });

    const groups = memberships.map(m => m.group);
    return NextResponse.json({ groups });
  } catch (error) {
    console.error('[GET GROUPS]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function generateUniqueSlug(name) {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  
  let slug = base;
  let counter = 1;
  let isUnique = false;
  
  while (!isUnique) {
    const existing = await prisma.group.findUnique({
      where: { id: slug }
    });
    if (!existing) {
      isUnique = true;
    } else {
      slug = `${base}-${counter}`;
      counter++;
    }
  }
  return slug;
}

// POST: Create group + creator membership
export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { name, category, startDate, endDate } = await req.json();
    if (!name?.trim() || !category) {
      return NextResponse.json({ error: 'Group name and category are required' }, { status: 400 });
    }

    if (category === 'Trip' && (!startDate || !endDate)) {
      return NextResponse.json({ error: 'Start and End dates are required for Trip category' }, { status: 400 });
    }

    // Generate unique 8-character invite code
    let inviteCode = '';
    let isUnique = false;
    while (!isUnique) {
      inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      const existing = await prisma.group.findUnique({ where: { inviteCode } });
      if (!existing) isUnique = true;
    }

    // Generate unique slug for id
    const slug = await generateUniqueSlug(name);

    const group = await prisma.group.create({
      data: {
        id: slug,
        name: name.trim(),
        category,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        inviteCode,
        members: {
          create: {
            userId,
            inviteStatus: 'ACCEPTED'
          }
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, email: true }
            }
          }
        }
      }
    });

    return NextResponse.json({ group }, { status: 201 });
  } catch (error) {
    console.error('[POST GROUP]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
