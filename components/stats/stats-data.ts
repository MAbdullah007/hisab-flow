// Pure stats computations (no React). Local dates only.

import { addDays, localDate, parseLocalDate } from '@/lib/date';
import type { Budget, Category, Transaction } from '@/lib/types';

export type Period = 'week' | 'month' | 'year' | 'fy' | 'custom';
export type Kind = 'expense' | 'income';

export interface Range {
  from: string; // inclusive YYYY-MM-DD
  to: string; // inclusive
  days: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => localDate(new Date(y, m, d));

/** Range for a period shifted by `offset` steps (0 = current, -1 = previous ...). */
export function rangeFor(period: Period, offset: number, custom: { from: string; to: string }, today = new Date()): Range {
  let from: string;
  let to: string;
  const y = today.getFullYear();
  const m = today.getMonth();
  if (period === 'week') {
    // Monday-first week
    const dow = (today.getDay() + 6) % 7;
    from = addDays(localDate(today), -dow + offset * 7);
    to = addDays(from, 6);
  } else if (period === 'month') {
    from = ymd(y, m + offset, 1);
    to = ymd(y, m + offset + 1, 0);
  } else if (period === 'year') {
    from = `${y + offset}-01-01`;
    to = `${y + offset}-12-31`;
  } else if (period === 'fy') {
    // Pakistan financial year: 1 July - 30 June
    const startY = (m >= 6 ? y : y - 1) + offset;
    from = `${startY}-07-01`;
    to = `${startY + 1}-06-30`;
  } else {
    from = custom.from <= custom.to ? custom.from : custom.to;
    to = custom.from <= custom.to ? custom.to : custom.from;
  }
  const days = Math.round((parseLocalDate(to).getTime() - parseLocalDate(from).getTime()) / 86_400_000) + 1;
  return { from, to, days };
}

/** The period right before `r` with the same shape. */
export function previousRange(period: Period, offset: number, r: Range, custom: { from: string; to: string }): Range {
  if (period === 'custom') {
    const to = addDays(r.from, -1);
    const from = addDays(to, -(r.days - 1));
    return { from, to, days: r.days };
  }
  return rangeFor(period, offset - 1, custom);
}

export function inRange(txs: Transaction[], kind: Kind, r: Range): Transaction[] {
  return txs.filter((t) => t.type === kind && t.date >= r.from && t.date <= r.to);
}

export interface CatSlice {
  key: string; // category id as string, or 'others' / 'none'
  categoryId?: number;
  name: string;
  color: string;
  icon: string;
  total: number;
  count: number;
  pct: number;
  members?: CatSlice[]; // for "others"
}

export function byCategory(txs: Transaction[], categories: Category[], noneLabel: string): CatSlice[] {
  const cats = new Map(categories.map((c) => [c.id, c]));
  const map = new Map<string, CatSlice>();
  let sum = 0;
  for (const t of txs) {
    const c = t.categoryId != null ? cats.get(t.categoryId) : undefined;
    const key = c?.id != null ? String(c.id) : 'none';
    let s = map.get(key);
    if (!s) {
      s = { key, categoryId: c?.id, name: c?.name ?? noneLabel, color: c?.color ?? '#94a3b8', icon: c?.icon ?? 'Tag', total: 0, count: 0, pct: 0 };
      map.set(key, s);
    }
    s.total += t.amount;
    s.count += 1;
    sum += t.amount;
  }
  const list = [...map.values()].sort((a, b) => b.total - a.total);
  for (const s of list) s.pct = sum > 0 ? s.total / sum : 0;
  return list;
}

/** Top 6 + "Others" for the donut. */
export function donutSlices(list: CatSlice[], otherLabel: string): CatSlice[] {
  if (list.length <= 7) return list;
  const top = list.slice(0, 6);
  const rest = list.slice(6);
  const total = rest.reduce((a, s) => a + s.total, 0);
  const count = rest.reduce((a, s) => a + s.count, 0);
  const pct = rest.reduce((a, s) => a + s.pct, 0);
  return [...top, { key: 'others', name: otherLabel, color: '#94a3b8', icon: 'Tag', total, count, pct, members: rest }];
}

export interface Bucket {
  key: string; // YYYY-MM-DD or YYYY-MM
  label: string;
  total: number;
}

/** Daily buckets for short ranges (<= 62 days), monthly otherwise. */
export function trendBuckets(txs: Transaction[], r: Range, monthShort: (ym: string) => string): { unit: 'day' | 'month'; buckets: Bucket[] } {
  if (r.days <= 62) {
    const map = new Map<string, number>();
    for (const t of txs) map.set(t.date, (map.get(t.date) ?? 0) + t.amount);
    const buckets: Bucket[] = [];
    for (let i = 0; i < r.days; i++) {
      const d = addDays(r.from, i);
      buckets.push({ key: d, label: String(Number(d.slice(8))), total: map.get(d) ?? 0 });
    }
    return { unit: 'day', buckets };
  }
  const map = new Map<string, number>();
  for (const t of txs) {
    const k = t.date.slice(0, 7);
    map.set(k, (map.get(k) ?? 0) + t.amount);
  }
  const buckets: Bucket[] = [];
  const start = parseLocalDate(r.from);
  const end = r.to.slice(0, 7);
  for (let i = 0; i < 240; i++) {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    if (k > end) break;
    buckets.push({ key: k, label: monthShort(k), total: map.get(k) ?? 0 });
  }
  return { unit: 'month', buckets };
}

export interface CompareRow {
  key: string;
  name: string;
  color: string;
  icon: string;
  now: number;
  prev: number;
  delta: number;
}

export function compareRows(now: CatSlice[], prev: CatSlice[]): CompareRow[] {
  const map = new Map<string, CompareRow>();
  for (const s of now) map.set(s.key, { key: s.key, name: s.name, color: s.color, icon: s.icon, now: s.total, prev: 0, delta: 0 });
  for (const s of prev) {
    const r = map.get(s.key) ?? { key: s.key, name: s.name, color: s.color, icon: s.icon, now: 0, prev: 0, delta: 0 };
    r.prev = s.total;
    map.set(s.key, r);
  }
  const rows = [...map.values()];
  for (const r of rows) r.delta = r.now - r.prev;
  return rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 8);
}

/** Overall monthly budget per day (for the daily-budget line), or null. */
export function dailyBudget(budgets: Budget[], r: Range, period: Period): number | null {
  if (period !== 'month') return null;
  const b = budgets.find((x) => x.categoryId == null && x.amount > 0);
  return b ? b.amount / r.days : null;
}

/** Round up to a "nice" axis maximum. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
