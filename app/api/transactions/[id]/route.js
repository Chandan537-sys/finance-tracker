import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// DELETE /api/transactions/[id]
// Uses a single deleteMany with compound WHERE (id + userId) — no need for a findUnique first
export async function DELETE(req, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;

    // Compound where: only deletes if the transaction both exists AND belongs to this user
    // Saves one full DB round-trip vs findUnique → then delete
    const result = await prisma.transaction.deleteMany({
      where: { id, userId },
    });

    if (result.count === 0) {
      // Either not found or belongs to a different user
      return NextResponse.json({ error: 'Not found or forbidden' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE TRANSACTION]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
