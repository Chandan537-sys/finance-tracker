import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import DashboardClient from './DashboardClient';

export const metadata = {
  title: 'Dashboard — LAXMI',
  description: 'Track your expenses and manage your monthly budget with LAXMI.',
  icons: { icon: '/logo1.svg' },
};

export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) redirect('/sign-in');

  // Fetch user record + transactions in parallel
  const [dbUser, rawTransactions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        currentBalance: true,
        initialBalance: true,
        consentGiven: true,
        bankKeywords: true,
      },
    }),
    prisma.transaction.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' },
      select: {
        id: true,
        merchant: true,
        amount: true,
        type: true,
        category: true,
        timestamp: true,
        senderOrReceiver: true,
      },
    }),
  ]);

  // Create new user record on first login
  if (!dbUser) {
    const clerkUser = await currentUser();
    const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
    await prisma.user.create({
      data: { id: userId, email, currentBalance: 0.0, initialBalance: 0.0 },
    });
  }

  // Serialise to plain JSON-safe objects
  const transactions = rawTransactions.map((tx) => ({
    id: tx.id,
    title: tx.merchant ?? tx.senderOrReceiver ?? 'Unnamed',
    amount: tx.amount,
    type: tx.type,
    category: tx.category,
    date: tx.timestamp.toISOString(),
  }));

  const currentBalance = dbUser?.currentBalance ?? 0;
  const needsOnboarding = !dbUser?.consentGiven;

  return (
    <DashboardClient
      initialTransactions={transactions}
      currentBalance={currentBalance}
      needsOnboarding={needsOnboarding}
      userId={userId}
    />
  );
}
