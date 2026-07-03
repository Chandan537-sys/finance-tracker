import { prisma } from '@/lib/prisma';

/**
 * Calculates net balances and generates simplified debt instructions for a group.
 * @param {string} groupId 
 * @returns {Promise<{ members: Array, debts: Array }>}
 */
export async function calculateGroupBalances(groupId) {
  // 1. Fetch group members (accepted)
  const groupMembers = await prisma.groupMember.findMany({
    where: { groupId, inviteStatus: 'ACCEPTED' },
    include: {
      user: {
        select: { id: true, email: true }
      }
    }
  });

  const memberIds = groupMembers.map(m => m.user.id);
  const userMap = {};
  groupMembers.forEach(m => {
    userMap[m.user.id] = m.user;
  });

  // Initialize net balance mapping
  const balances = {};
  memberIds.forEach(id => {
    balances[id] = 0;
  });

  // 2. Fetch all shared expenses and their splits
  const expenses = await prisma.sharedExpense.findMany({
    where: { groupId },
    include: {
      splits: true
    }
  });

  // Aggregate expenses
  expenses.forEach(exp => {
    const paidById = exp.paidById;
    // Add paid amount to payer's balance
    if (balances[paidById] !== undefined) {
      balances[paidById] += exp.totalAmount;
    }

    // Subtract splits from each member's balance
    exp.splits.forEach(split => {
      if (balances[split.userId] !== undefined) {
        balances[split.userId] -= split.amountOwed;
      }
    });
  });

  // 3. Fetch all settlements
  const settlements = await prisma.settlement.findMany({
    where: { groupId }
  });

  // Aggregate settlements
  settlements.forEach(set => {
    // Payer's balance increases (gets closer to 0 or becomes positive)
    if (balances[set.paidById] !== undefined) {
      balances[set.paidById] += set.amount;
    }
    // Receiver's balance decreases (gets closer to 0 or becomes negative)
    if (balances[set.paidToId] !== undefined) {
      balances[set.paidToId] -= set.amount;
    }
  });

  // Format member balances for display
  const memberBalances = groupMembers.map(m => ({
    userId: m.user.id,
    email: m.user.email,
    netBalance: Math.round(balances[m.user.id] * 100) / 100
  }));

  // 4. Simplify Debts (greedy algorithm)
  const debtors = [];
  const creditors = [];

  Object.keys(balances).forEach(id => {
    const bal = Math.round(balances[id] * 100) / 100;
    if (bal < -0.01) {
      debtors.push({ id, balance: bal });
    } else if (bal > 0.01) {
      creditors.push({ id, balance: bal });
    }
  });

  // Sort debtors ascending (largest debt first) and creditors descending (largest credit first)
  debtors.sort((a, b) => a.balance - b.balance);
  creditors.sort((a, b) => b.balance - a.balance);

  const debts = [];
  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];

    const debtAmount = Math.min(Math.abs(debtor.balance), creditor.balance);

    debts.push({
      fromId: debtor.id,
      fromEmail: userMap[debtor.id].email,
      toId: creditor.id,
      toEmail: userMap[creditor.id].email,
      amount: Math.round(debtAmount * 100) / 100
    });

    // Update balances
    debtor.balance += debtAmount;
    creditor.balance -= debtAmount;

    if (Math.abs(debtor.balance) < 0.01) {
      dIdx++;
    }
    if (Math.abs(creditor.balance) < 0.01) {
      cIdx++;
    }
  }

  return {
    members: memberBalances,
    debts
  };
}
