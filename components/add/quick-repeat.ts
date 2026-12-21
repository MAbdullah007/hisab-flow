// Quick-repeat chips ("Chai 50", "Rickshaw 200"): things the user logs again and again.
// Used by the Add sheet (filtered by type) and by Home (UI-B). Tap = save instantly with Undo.

import { db } from '@/lib/db';
import { addDays, localDate, localTime, parseLocalDate } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { translate } from '@/lib/i18n';
import { haptic } from '@/lib/ui/haptics';
import { showUndo, toastError } from '@/lib/ui/toast';
import type { Transaction, TransactionType } from '@/lib/types';

export interface QuickRepeat {
  title: string;
  amount: number;
  categoryId?: number;
  accountId: number;
  type: TransactionType;
}

const WINDOW_DAYS = 60;
const MIN_ENTRIES = 5;
const byRevision = new WeakMap<Transaction[], { day: string; limit: number; items: QuickRepeat[] }>();

/**
 * Top `limit` repeated entries (same title + amount, used 2+ times) in the last 60 days,
 * ranked by frequency x recency. Empty until the user has at least 5 entries.
 * Transfers are skipped unless `type` is 'transfer'.
 */
export function getQuickRepeats(
  transactions: Transaction[],
  type?: TransactionType,
  limit = 6
): QuickRepeat[] {
  if (transactions.length < MIN_ENTRIES) return [];
  const today = localDate();
  if (type !== 'transfer') {
    const cached = byRevision.get(transactions);
    if (cached?.day === today && cached.limit >= limit) {
      return (type ? cached.items.filter(item => item.type === type) : cached.items).slice(0, limit);
    }
  }
  const from = addDays(today, -WINDOW_DAYS);
  const todayMs = parseLocalDate(today).getTime();
  type Ranked = QuickRepeat & { count: number; score: number; last: number };
  const groups = new Map<string, Ranked>();

  const weights = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.date < from || tx.date > today) continue;
    if ((type === 'transfer') !== (tx.type === 'transfer')) continue;
    const title = tx.title?.trim();
    if (!title || !(tx.amount > 0)) continue;
    const key = `${tx.type}|${title.toLowerCase()}|${tx.amount}`;
    let weight = weights.get(tx.date);
    if (weight == null) {
      const daysAgo = Math.max(0, Math.round((todayMs - parseLocalDate(tx.date).getTime()) / 86400000));
      weight = 1 / (1 + daysAgo / 14);
      weights.set(tx.date, weight);
    }
    const g = groups.get(key);
    if (!g) {
      groups.set(key, {
        title,
        amount: tx.amount,
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        type: tx.type,
        count: 1,
        score: weight,
        last: tx.createdAt || 0,
      });
    } else {
      g.count += 1;
      g.score += weight;
      if ((tx.createdAt || 0) >= g.last) {
        // follow the latest category/account the user picked for this item
        g.last = tx.createdAt || 0;
        g.categoryId = tx.categoryId;
        g.accountId = tx.accountId;
        g.title = title;
      }
    }
  }

  // The union of each type's top N also contains the global top N.
  // Keep ties in original insertion order, including across types.
  const ranks = new Map<TransactionType, Ranked[]>();
  const compare = (a: {score:number; last:number}, b: {score:number; last:number}) => b.score - a.score || b.last - a.last;
  for (const item of groups.values()) {
    if (item.count < 2) continue;
    let top = ranks.get(item.type);
    if (!top) { top = []; ranks.set(item.type,top); }
    if (top.length >= limit && (!top.length || compare(item,top[top.length-1]) >= 0)) continue;
    let i = top.length;
    while (i && compare(item,top[i-1]) < 0) i--;
    top.splice(i,0,item);
    if (top.length > limit) top.pop();
  }
  const best = new Set([...ranks.values()].flat());
  const shortlist = [];
  for (const item of groups.values()) if (best.has(item)) shortlist.push(item);
  const items = shortlist.sort(compare)
    .map(({ title, amount, categoryId, accountId, type: tp }) => ({ title, amount, categoryId, accountId, type: tp }));
  if (type !== 'transfer') byRevision.set(transactions, {day: today, limit, items});
  return (type ? items.filter(item => item.type === type) : items).slice(0,limit);
}

/** Save a quick-repeat item for `today` (YYYY-MM-DD) and show "Likh diya" with Undo. Never throws. */
export async function saveQuickRepeat(item: QuickRepeat, today: string): Promise<boolean> {
  try {
    const settings = await db.settings.toCollection().first();
    let accountId = item.accountId;
    if (accountId == null || !(await db.accounts.get(accountId))) {
      accountId = (await db.accounts.toCollection().first())?.id ?? accountId;
    }
    const row: Omit<Transaction, 'id'> = {
      type: item.type,
      amount: item.amount,
      title: item.title,
      description: '',
      categoryId: item.type === 'transfer' ? undefined : item.categoryId,
      accountId,
      date: today || localDate(),
      time: localTime(),
      createdAt: Date.now(),
    };
    const id = (await db.transactions.add(row as Transaction)) as number;
    haptic('save', settings?.haptics !== false);
    const money = formatMoney(item.amount, settings?.currency || 'Rs', false, settings?.numberFormat ?? 'pk');
    showUndo(
      translate('add.savedToast', { title: item.title, amount: money }),
      async () => {
        await db.transactions.delete(id);
      },
      { label: translate('common.undo') }
    );
    return true;
  } catch (err) {
    console.warn('[HisabFlow] quick repeat failed', err);
    haptic('error');
    toastError(translate('common.saveFailed'));
    return false;
  }
}
