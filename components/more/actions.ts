// DB actions for More pages (bills, committee, udhaar). Every write: one Dexie transaction,
// try/catch -> error toast, success -> toast with Undo that restores the exact previous rows.

import { db } from '@/lib/db';
import { localDate, localMonth, localTime } from '@/lib/date';
import { translate } from '@/lib/i18n';
import type { AppData } from '@/lib/app-data';
import type { Bill, Category, Committee, DebtRecord } from '@/lib/types';
import { showUndo, toastError } from '@/lib/ui/toast';

const tr = (k: string, v?: Record<string, string | number>) => translate(k, v);

function undoOpts() {
  return { label: tr('common.undo') };
}

/** Find a category by name/type, or create it (inside the caller's transaction). */
async function ensureCategory(name: string, type: 'expense' | 'income', icon: string, color: string): Promise<number> {
  const all = await db.categories.where('type').equals(type).toArray();
  const hit = all.find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
  if (hit?.id != null) return hit.id;
  const cat: Category = { name, type, icon, color };
  return (await db.categories.add(cat)) as number;
}

function firstAccountId(data: AppData, preferred?: number): number | undefined {
  if (preferred != null && data.accounts.some((a) => a.id === preferred)) return preferred;
  return data.accounts[0]?.id;
}

function billCategoryName(data: AppData): string {
  const byName = data.categories.find((c) => c.type === 'expense' && /bill|utilit/i.test(c.name));
  return byName?.name ?? 'Bills & Utilities';
}

/** Mark a bill paid for this month: logs the expense, learns the amount, sets lastPaidMonth. */
export async function payBill(data: AppData, bill: Bill, amount: number, money: string): Promise<boolean> {
  if (bill.id == null) return false;
  const billId = bill.id;
  const accountId = firstAccountId(data, bill.accountId);
  if (accountId == null) {
    toastError(tr('more.noAccount'));
    return false;
  }
  const before = { ...bill };
  let txId: number | undefined;
  try {
    await db.transaction('rw', db.transactions, db.bills, db.categories, async () => {
      const latest = await db.bills.get(billId);
      if (!latest || latest.lastPaidMonth === localMonth()) throw Error('Already recorded or removed');
      let categoryId = latest.categoryId;
      if (categoryId == null || !(await db.categories.get(categoryId))) {
        categoryId = await ensureCategory(billCategoryName(data), 'expense', 'Zap', '#eab308');
      }
      const now = new Date();
      txId = (await db.transactions.add({
        type: 'expense',
        amount,
        title: bill.name,
        description: bill.referenceNo ? `${tr('more.billRef')}: ${bill.referenceNo}` : '',
        categoryId,
        accountId,
        date: localDate(now),
        time: localTime(now),
        createdAt: now.getTime(),
      })) as number;
      await db.bills.update(billId, { lastPaidMonth: localMonth(now), amount });
    });
  } catch (err) {
    console.warn('[HisabFlow] pay bill failed', err);
    toastError(tr('common.saveFailed'));
    return false;
  }
  showUndo(
    tr('more.billPaidToast', { name: bill.name, amount: money }),
    async () => {
      await db.transaction('rw', db.transactions, db.bills, async () => {
        if (txId != null) await db.transactions.delete(txId);
        await db.bills.put(before);
      });
    },
    undoOpts()
  );
  return true;
}

/** Committee: pay this month's installment (expense) or receive the payout (income). */
export async function committeeMoney(
  data: AppData,
  c: Committee,
  kind: 'pay' | 'receive',
  month: string,
  money: string
): Promise<boolean> {
  if (c.id == null) return false;
  const cid = c.id;
  const accountId = firstAccountId(data, c.accountId);
  if (accountId == null) {
    toastError(tr('more.noAccount'));
    return false;
  }
  const before: Committee = { ...c, paidMonths: [...c.paidMonths] };
  let txId: number | undefined;
  try {
    await db.transaction('rw', db.transactions, db.committees, db.categories, async () => {
      const latest = await db.committees.get(cid);
      if (!latest || (kind === 'pay' ? latest.paidMonths.includes(month) : latest.received))
        throw Error('Already recorded or removed');
      const type = kind === 'pay' ? 'expense' : 'income';
      const categoryId = await ensureCategory(
        kind === 'pay' ? 'Committee' : 'Committee payout',
        type,
        kind === 'pay' ? 'Users' : 'HandCoins',
        kind === 'pay' ? '#14b8a6' : '#10b981'
      );
      const now = new Date();
      txId = (await db.transactions.add({
        type,
        amount: kind === 'pay' ? c.monthlyAmount : c.monthlyAmount * c.members,
        title: `${c.name} (${kind === 'pay' ? tr('more.committeeInstallment') : tr('more.committeePayout')})`,
        description: '',
        categoryId,
        accountId,
        date: localDate(now),
        time: localTime(now),
        createdAt: now.getTime(),
      })) as number;
      if (kind === 'pay') {
        const paid = Array.from(new Set([...latest.paidMonths, month])).sort();
        await db.committees.update(cid, { paidMonths: paid });
      } else {
        await db.committees.update(cid, { received: true });
      }
    });
  } catch (err) {
    console.warn('[HisabFlow] committee write failed', err);
    toastError(tr('common.saveFailed'));
    return false;
  }
  showUndo(
    kind === 'pay' ? tr('more.committeePaidToast', { amount: money }) : tr('more.committeeReceivedToast', { amount: money }),
    async () => {
      await db.transaction('rw', db.transactions, db.committees, async () => {
        if (txId != null) await db.transactions.delete(txId);
        await db.committees.put(before);
      });
    },
    undoOpts()
  );
  return true;
}

/**
 * Udhaar settle: apply `amount` to the person's open records of one direction, oldest first.
 * direction 'lent' = they paid me back; 'borrowed' = I paid them back.
 */
export async function settleUdhaar(
  records: DebtRecord[],
  direction: 'lent' | 'borrowed',
  amount: number,
  doneMsg: string
): Promise<boolean> {
  const open = records
    .filter((r) => r.type === direction && !r.settled && r.id != null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id ?? 0) - (b.id ?? 0)));
  if (!open.length || !(amount > 0)) return false;
  const before = open.map((r) => ({ ...r, payments: r.payments ? [...r.payments] : undefined }));
  const today = localDate();
  let left = amount;
  const updated: DebtRecord[] = [];
  for (const r of open) {
    if (left <= 0) break;
    const remaining = Math.max(0, r.amount - r.paidAmount);
    const pay = Math.min(remaining, left);
    if (pay <= 0) continue;
    left = Math.round((left - pay) * 100) / 100;
    const paidAmount = Math.round((r.paidAmount + pay) * 100) / 100;
    updated.push({
      ...r,
      paidAmount,
      settled: paidAmount >= r.amount,
      payments: [...(r.payments ?? []), { amount: pay, date: today }],
    });
  }
  try {
    await db.debts.bulkPut(updated);
  } catch (err) {
    console.warn('[HisabFlow] settle failed', err);
    toastError(tr('common.saveFailed'));
    return false;
  }
  showUndo(
    doneMsg,
    async () => {
      await db.debts.bulkPut(before);
    },
    undoOpts()
  );
  return true;
}
