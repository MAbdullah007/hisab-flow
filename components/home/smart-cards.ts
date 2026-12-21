// Decides which smart cards Home shows (max 2 cards + the slim udhaar row, most urgent first, hidden for today when dismissed).
// Pure: no DB writes here.

import { monthData } from './month-data';
import type { AppData } from '@/lib/app-data';
import { localDate, localMonth } from '@/lib/date';
import type { Bill, Committee } from '@/lib/types';
import { daysInMonth, shiftMonth } from './helpers';
import { displayName } from '@/lib/categories';

export type SmartCard =
  | { id: string; kind: 'bill'; urgency: number; bill: Bill; daysLeft: number; overdue: boolean }
  | {
      id: string;
      kind: 'udhaar';
      urgency: number;
      lena: number;
      dena: number;
      people: number;
      /** people you will get money from / have to pay, and one name of each (for the one-line row) */
      lenaPeople: number;
      denaPeople: number;
      lenaName?: string;
      denaName?: string;
    }
  | { id: string; kind: 'committee'; urgency: number; committee: Committee; daysLeft: number | null }
  | { id: string; kind: 'salary'; urgency: number; income: number; billsLeft: number; committeeLeft: number }
  | { id: string; kind: 'monthlyTip' | 'limitTip'; urgency: number }
  | { id: string; kind: 'backup'; urgency: number; newEntries: number; days: number }
  | { id: string; kind: 'summary'; urgency: number; month: string; expense: number; income: number; topCategory?: string }
  | { id: string; kind: 'insight'; urgency: number; categoryName: string; pct: number; amount: number };

const DAY = 86_400_000;

function monthIndex(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + (m - 1);
}

export function computeSmartCards(data: AppData, now: Date = new Date()): SmartCard[] {
  if (!data.ready) return [];
  const today = localDate(now);
  const month = localMonth(now);
  const day = now.getDate();
  const dim = daysInMonth(month);
  const dismissed = data.settings.dismissedCards ?? {};
  const cards: SmartCard[] = [];
  const txs = data.transactions;

  // 1. Bills due in <= 5 days or overdue (not yet paid this month)
  for (const bill of data.bills) {
    if (!bill.active || bill.id == null || bill.lastPaidMonth === month) continue;
    const due = Math.min(Math.max(1, bill.dueDay || 1), dim);
    const daysLeft = due - day;
    if (daysLeft > 5) continue;
    cards.push({
      id: `bill:${bill.id}:${month}`,
      kind: 'bill',
      urgency: daysLeft < 0 ? 100 + Math.min(30, -daysLeft) : 90 - daysLeft,
      bill,
      daysLeft,
      overdue: daysLeft < 0,
    });
  }

  // 2. Open udhaar
  let lena = 0;
  let dena = 0;
  const people = new Set<string>();
  const lenaPeople = new Map<string, string>();
  const denaPeople = new Map<string, string>();
  for (const d of data.debts) {
    if (d.settled) continue;
    const left = Math.max(0, (d.amount || 0) - (d.paidAmount || 0));
    if (left <= 0) continue;
    const name = d.personName.trim();
    const key = name.toLowerCase();
    people.add(key);
    if (d.type === 'lent') {
      lena += left;
      if (!lenaPeople.has(key)) lenaPeople.set(key, name);
    } else {
      dena += left;
      if (!denaPeople.has(key)) denaPeople.set(key, name);
    }
  }
  if (lena + dena > 0)
    cards.push({
      id: 'udhaar',
      kind: 'udhaar',
      urgency: 40,
      lena,
      dena,
      people: people.size,
      lenaPeople: lenaPeople.size,
      denaPeople: denaPeople.size,
      lenaName: lenaPeople.values().next().value,
      denaName: denaPeople.values().next().value,
    });

  // 3. Committee installment due this month
  for (const c of data.committees) {
    if (!c.active || c.id == null) continue;
    const start = monthIndex(c.startMonth || month);
    const cur = monthIndex(month);
    if (cur < start || cur > start + Math.max(1, c.members || 1) - 1) continue;
    if ((c.paidMonths ?? []).includes(month)) continue;
    const daysLeft = c.dueDay ? Math.min(c.dueDay, dim) - day : null;
    cards.push({
      id: `committee:${c.id}:${month}`,
      kind: 'committee',
      urgency: daysLeft != null && daysLeft <= 5 ? 75 - Math.max(0, daysLeft) : 50,
      committee: c,
      daysLeft,
    });
  }

  // 4. Salary-day plan: on the 1st, or the day a big income (>= 50% of last month's income) is logged
  const lastMonth = shiftMonth(month, -1);
  const previous = monthData(txs,lastMonth);
  const current = monthData(txs,month);
  const lastIncome = previous.income;
  const todayIncome = current.largestIncome.get(today) ?? 0;
  const { expense: monthExpense, income: monthIncome } = current;
  const bigIncomeToday = todayIncome > 0 && lastIncome > 0 && todayIncome >= lastIncome * 0.5;
  if ((day === 1 && txs.length > 0) || bigIncomeToday) {
    const billsLeft = data.bills
      .filter((b) => b.active && b.lastPaidMonth !== month)
      .reduce((s, b) => s + (b.amount || 0), 0);
    const committeeLeft = data.committees
      .filter((c) => c.active && !(c.paidMonths ?? []).includes(month))
      .reduce((s, c) => s + (c.monthlyAmount || 0), 0);
    cards.push({
      id: `salary:${month}`,
      kind: 'salary',
      urgency: bigIncomeToday ? 65 : 45,
      income: bigIncomeToday ? todayIncome : monthIncome,
      billsLeft,
      committeeLeft,
    });
  }

  // 5. Backup due: >= 50 new entries, or 14+ days with new entries
  if (data.settings.backupReminders !== false && txs.length > 0) {
    const since = data.settings.lastBackupAt ?? 0;
    let newEntries = 0;
    let oldest = Infinity;
    for (const t of txs) {
      if ((t.createdAt || 0) > since) newEntries++;
      if (t.createdAt && t.createdAt < oldest) oldest = t.createdAt;
    }
    const ref = since || (Number.isFinite(oldest) ? oldest : now.getTime());
    const days = Math.floor((now.getTime() - ref) / DAY);
    if (newEntries >= 50 || (days >= 14 && newEntries > 0)) {
      cards.push({ id: 'backup', kind: 'backup', urgency: 30, newEntries, days });
    }
  }

  // 6. Month summary: last day of the month (this month) and the 1st (last month)
  if (day === dim || day === 1) {
    const sm = day === 1 ? lastMonth : month;
    const { expense, income, byCategory: byCat } = monthData(txs,sm);
    if (expense > 0) {
      let topId: number | undefined;
      let topAmt = 0;
      for (const [id, amt] of byCat) if (amt > topAmt) [topId, topAmt] = [id, amt];
      cards.push({
        id: `summary:${sm}`,
        kind: 'summary',
        urgency: 20,
        month: sm,
        expense,
        income,
        topCategory: displayName(data.categories.find((c) => c.id === topId)) || undefined,
      });
    }
  }

  // 7. Spending spike vs last month (gentle insight, lowest priority)
  if (day >= 7 && monthExpense > 0) {
    const cur = current.byCategory;
    const prev = previous.byCategory;
    let best: { id: number; pct: number; amount: number } | null = null;
    for (const [id, amt] of cur) {
      const p = prev.get(id) ?? 0;
      if (p < 500 || amt <= p) continue;
      const pct = Math.round(((amt - p) / p) * 100);
      if (pct >= 25 && (!best || pct > best.pct)) best = { id, pct, amount: amt };
    }
    if (best) {
      const name = displayName(data.categories.find((c) => c.id === best!.id)) || undefined;
      if (name) cards.push({ id: `insight:${month}`, kind: 'insight', urgency: 10, categoryName: name, pct: best.pct, amount: best.amount });
    }
  }

  // Only consider a small sample from the cached month buckets. Never schedule
  // anything automatically or displace a bill, backup, or other existing card.
  if (!cards.some(c=>c.kind!=='udhaar') && !data.settings.hideBalances) {
    const limit = data.budgets.find(b=>b.categoryId==null && b.amount>0);
    if (limit && !limit.rollover && monthExpense>limit.amount) {
      cards.push({id:'limit-tip',kind:'limitTip',urgency:1});
    } else if (!data.recurring.length && previous.items.length && current.items.length) {
      const key = (t: typeof txs[number]) =>
        JSON.stringify([t.accountId,t.categoryId,t.amount,t.date.slice(8),t.title.trim().toLowerCase()]);
      const eligible = (t: typeof txs[number]) => t.type==='expense' && t.title?.trim() && t.date<=today;
      const older = new Set(previous.items.slice(-40).filter(eligible).map(key));
      if (current.items.slice(-40).some(t=>eligible(t) && older.has(key(t)))) {
        cards.push({id:'monthly-tip',kind:'monthlyTip',urgency:1});
      }
    }
  }

  const live = cards.filter((c) => dismissed[c.id] !== today).sort((a, b) => b.urgency - a.urgency);
  // Open udhaar is a slim one-line row, so it never takes one of the 2 card slots.
  const udhaar = live.find((c) => c.kind === 'udhaar');
  const top = live.filter((c) => c.kind !== 'udhaar').slice(0, 2);
  return udhaar ? [...top, udhaar] : top;
}
