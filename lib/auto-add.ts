// Regular payments auto-add (UI-C). The shell calls runAutoAdd(data) once per app open.
// - Only rules with autoAdd === true (old rules without the flag stay manual: no surprise entries).
// - Once per month per rule: when today's day >= the rule's day (31 -> last day of short months).
// - Entry is dated on the due day of this month, not "today".
// - Idempotent: one Dexie rw transaction re-reads every rule inside it, so two parallel calls can
//   never add the same rule twice in a month.
// Returns one human summary per created entry (current language). undoLastAutoAdd() removes them
// again but keeps the month marked as done, so they are not re-created on the next open.

import { db } from './db';
import { localDate, localMonth, localTime } from './date';
import { formatMoney } from './format';
import { translate } from './i18n';
import type { AppData } from './app-data';
import type { Transaction } from './types';

let inFlight: Promise<string[]> | null = null;
let lastCreated: number[] = [];

function lastDay(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export async function runAutoAdd(data: AppData): Promise<string[]> {
  if (typeof window === 'undefined') return [];
  // cheap exit before touching the DB
  const month = localMonth();
  const todayDay = new Date().getDate();
  const maybe = data.recurring.some(
    (r) => r.autoAdd === true && r.lastAppliedMonth !== month && Math.min(r.dayOfMonth, lastDay(month)) <= todayDay
  );
  if (!maybe) return [];
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const summaries: string[] = [];
    const created: number[] = [];
    const cur = data.settings.currency || 'Rs';
    const fmt = data.settings.numberFormat === 'intl' ? 'intl' : 'pk';
    try {
      await db.transaction('rw', db.recurring, db.transactions, db.accounts, async () => {
        const rules = await db.recurring.toArray();
        const accounts = await db.accounts.toArray();
        const fallbackAcc = accounts[0]?.id;
        const now = new Date();
        for (const r of rules) {
          if (r.id == null || r.autoAdd !== true) continue;
          if (r.lastAppliedMonth === month) continue;
          const due = Math.min(Math.max(1, r.dayOfMonth || 1), lastDay(month));
          if (due > todayDay) continue;
          if (!(r.amount > 0)) continue;
          const accountId = accounts.some((a) => a.id === r.accountId) ? r.accountId : fallbackAcc;
          if (accountId == null) continue;
          const tx: Transaction = {
            type: r.type,
            amount: r.amount,
            title: r.title,
            description: translate('more.autoAddNote'),
            categoryId: r.categoryId,
            accountId,
            date: `${month}-${String(due).padStart(2, '0')}`,
            time: localTime(now),
            createdAt: now.getTime(),
          };
          const id = (await db.transactions.add(tx)) as number;
          created.push(id);
          await db.recurring.update(r.id, { lastAppliedMonth: month });
          summaries.push(
            translate('more.autoAdded', { title: r.title, amount: formatMoney(r.amount, cur, false, fmt) })
          );
        }
      });
      lastCreated = created;
    } catch (err) {
      console.warn('[HisabFlow] auto-add failed', err);
      return [];
    }
    return summaries;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/** Undo the entries created by the last runAutoAdd call (month stays marked as done). */
export async function undoLastAutoAdd(): Promise<void> {
  const ids = lastCreated;
  lastCreated = [];
  if (ids.length) await db.transactions.bulkDelete(ids);
}

/** Used by "Abhi likh do" on the Regular payments page: log one rule now (today) and mark the month. */
export async function logRuleNow(ruleId: number): Promise<number | null> {
  const month = localMonth();
  let createdId: number | null = null;
  await db.transaction('rw', db.recurring, db.transactions, async () => {
    const r = await db.recurring.get(ruleId);
    if (!r || r.lastAppliedMonth === month) return;
    const now = new Date();
    createdId = (await db.transactions.add({
      type: r.type,
      amount: r.amount,
      title: r.title,
      description: translate('more.autoAddNote'),
      categoryId: r.categoryId,
      accountId: r.accountId,
      date: localDate(now),
      time: localTime(now),
      createdAt: now.getTime(),
    })) as number;
    await db.recurring.update(ruleId, { lastAppliedMonth: month });
  });
  return createdId;
}
