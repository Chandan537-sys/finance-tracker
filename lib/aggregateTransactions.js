/**
 * Aggregates an array of raw transaction objects into chart-ready data points.
 *
 * @param {Array}  transactions - Raw transactions: { amount, date, type, ... }
 * @param {'daily'|'weekly'|'monthly'} viewMode
 * @param {number} offset - How many periods back (0 = current, 1 = last, etc.)
 * @returns {{ data: Array<{label:string, amount:number}>, periodLabel: string }}
 */

import {
  startOfWeek, endOfWeek, addWeeks,
  startOfMonth, endOfMonth, addMonths,
  startOfQuarter, endOfQuarter, addQuarters,
  eachDayOfInterval, eachWeekOfInterval,
  format, isWithinInterval, getWeek, getMonth, getYear,
  parseISO,
} from 'date-fns';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function safeParse(ts) {
  if (!ts) return null;
  const d = typeof ts === 'string' ? parseISO(ts) : new Date(ts);
  return isNaN(d.getTime()) ? null : d;
}

export function aggregateTransactions(transactions, viewMode, offset = 0) {
  const now = new Date();

  // Only consider DEBIT transactions for spending chart
  const debits = transactions.filter(
    (tx) => !tx.type || tx.type === 'DEBIT',
  );

  // ── DAILY (Mon–Sun of the target week) ─────────────────────────────────────
  if (viewMode === 'daily') {
    const targetWeekStart = startOfWeek(addWeeks(now, -offset), { weekStartsOn: 1 });
    const targetWeekEnd   = endOfWeek(targetWeekStart, { weekStartsOn: 1 });

    const days = eachDayOfInterval({ start: targetWeekStart, end: targetWeekEnd });

    const data = days.map((day) => {
      const dayLabel = format(day, 'EEE'); // Mon, Tue…
      const dayTotal = debits
        .filter((tx) => {
          const d = safeParse(tx.date || tx.timestamp);
          return d && format(d, 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');
        })
        .reduce((sum, tx) => sum + (tx.amount || 0), 0);
      return { label: dayLabel, amount: Math.round(dayTotal * 100) / 100 };
    });

    const weekNum = getWeek(targetWeekStart, { weekStartsOn: 1 });
    const periodLabel = `Week ${weekNum}, ${format(targetWeekStart, 'MMM yyyy')}`;
    return { data, periodLabel };
  }

  // ── WEEKLY (Week 1–4 of the target month) ──────────────────────────────────
  if (viewMode === 'weekly') {
    const targetMonthStart = startOfMonth(addMonths(now, -offset));
    const targetMonthEnd   = endOfMonth(targetMonthStart);

    // Build up to 5 week buckets clipped to the month boundaries
    const weekStarts = eachWeekOfInterval(
      { start: targetMonthStart, end: targetMonthEnd },
      { weekStartsOn: 1 },
    );

    const data = weekStarts.map((ws, i) => {
      const we = endOfWeek(ws, { weekStartsOn: 1 });
      const clipStart = ws < targetMonthStart ? targetMonthStart : ws;
      const clipEnd   = we > targetMonthEnd   ? targetMonthEnd   : we;

      const weekTotal = debits
        .filter((tx) => {
          const d = safeParse(tx.date || tx.timestamp);
          return d && isWithinInterval(d, { start: clipStart, end: clipEnd });
        })
        .reduce((sum, tx) => sum + (tx.amount || 0), 0);

      return { label: `Wk ${i + 1}`, amount: Math.round(weekTotal * 100) / 100 };
    });

    const periodLabel = format(targetMonthStart, 'MMMM yyyy');
    return { data, periodLabel };
  }

  // ── MONTHLY (Month 1–4 of the target quarter) ──────────────────────────────
  if (viewMode === 'monthly') {
    const targetQuarterStart = startOfQuarter(addQuarters(now, -offset));
    const targetQuarterEnd   = endOfQuarter(targetQuarterStart);

    const months = [];
    let cursor = targetQuarterStart;
    while (cursor <= targetQuarterEnd) {
      months.push(cursor);
      cursor = addMonths(cursor, 1);
    }

    const data = months.map((m) => {
      const ms = startOfMonth(m);
      const me = endOfMonth(m);
      const monthTotal = debits
        .filter((tx) => {
          const d = safeParse(tx.date || tx.timestamp);
          return d && isWithinInterval(d, { start: ms, end: me });
        })
        .reduce((sum, tx) => sum + (tx.amount || 0), 0);

      return { label: format(m, 'MMM'), amount: Math.round(monthTotal * 100) / 100 };
    });

    const periodLabel = `Q${Math.ceil((getMonth(targetQuarterStart) + 1) / 3)} ${getYear(targetQuarterStart)}`;
    return { data, periodLabel };
  }

  return { data: [], periodLabel: '' };
}
