// Instant-open snapshot: a tiny copy of the home screen saved in localStorage after data loads,
// rendered synchronously on the next open (no "Rs 0" flash), then replaced by live Dexie data.

import { bookSuffix } from '../books';
import { computeAccountBalances } from '@/lib/db';
import { localDate, localMonth } from '@/lib/date';
import type { Account, AppSettings, Category, Transaction } from '@/lib/types';
import { BOOT_KEY } from './boot';

export const SNAPSHOT_KEY = 'hisabflow:snapshot:v1' + bookSuffix;
/** Read by the inline pre-paint script in app/layout.tsx. Keep the shape in sync. */
export const PREFS_KEY = 'hisabflow:prefs' + bookSuffix;

export interface HomeSnapshot {
  v: 1;
  savedAt: number;
  /** YYYY-MM the totals belong to */
  month: string;
  profileName: string;
  currency: string;
  hideBalances: boolean;
  theme: AppSettings['theme'];
  fontSize: NonNullable<AppSettings['fontSize']>;
  /** When true no money data is stored (lock screen comes first). */
  hasPin: boolean;
  totals: { income: number; expense: number; balance: number };
  /** v7 (optional, additive): expense total of `day` */
  todayExpense?: number;
  /** YYYY-MM-DD todayExpense belongs to */
  day?: string;
  /** account id -> current balance */
  balances: Record<number, number>;
  accounts: Account[];
  /** only the categories used by `recent` */
  categories: Category[];
  /** latest ~30 transactions, no receipt data */
  recent: Transaction[];
}

export interface Prefs {
  theme: AppSettings['theme'];
  fontSize: NonNullable<AppSettings['fontSize']>;
}

export function buildSnapshot(input: {
  settings: AppSettings;
  transactions: Transaction[];
  balances?: ReadonlyMap<number, number>;
  accounts: Account[];
  categories: Category[];
}): HomeSnapshot {
  const { settings, transactions, accounts, categories } = input;
  const month = localMonth();
  const hasPin = !!settings.pinHash;
  const base = {
    v: 1 as const,
    savedAt: Date.now(),
    month,
    profileName: settings.profileName || 'My Wallet',
    currency: settings.currency || 'Rs',
    hideBalances: !!settings.hideBalances,
    theme: settings.theme || 'system',
    fontSize: settings.fontSize || 'md',
    hasPin,
  };
  if (hasPin) {
    return { ...base, totals: { income: 0, expense: 0, balance: 0 }, balances: {}, accounts: [], categories: [], recent: [] };
  }

  let income = 0;
  let expense = 0;
  let todayExpense = 0;
  const day = localDate();
  for (const t of transactions) {
    if (!t.date.startsWith(month)) continue;
    if (t.type === 'expense' && t.date === day) todayExpense += t.amount;
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
  }
  const balMap = input.balances ?? computeAccountBalances(accounts, transactions);
  const balances: Record<number, number> = {};
  for (const [k, v] of balMap) balances[k] = v;

  // A snapshot stores only 30 rows. Avoid copying and sorting the entire ledger.
  const latest: Transaction[] = [];
  const compare = (a: Transaction, b: Transaction) =>
    b.date !== a.date ? (b.date > a.date ? 1 : -1) : b.createdAt - a.createdAt;
  // Most IDs arrive oldest first. Walk backwards and insert before equal keys
  // to preserve the original stable tie order even for imported transactions.
  for (let n = transactions.length - 1; n >= 0; n--) {
    const tx = transactions[n];
    if (latest.length === 30 && compare(tx, latest[29]) > 0) continue;
    let i = 0, end = latest.length;
    while (i < end) {
      const mid = (i + end) >>> 1;
      if (compare(tx, latest[mid]) <= 0) end = mid;
      else i = mid + 1;
    }
    latest.splice(i, 0, tx);
    if (latest.length > 30) latest.pop();
  }
  const recent = latest.map((t) => {
      const copy: Transaction = { ...t, description: (t.description || '').slice(0, 140) };
      delete copy.receiptImage;
      return copy;
    });
  const usedCats = new Set<number | undefined>(recent.map((t) => t.categoryId));
  return {
    ...base,
    totals: { income, expense, balance: income - expense },
    todayExpense,
    day,
    balances,
    accounts,
    categories: categories.filter((c) => usedCats.has(c.id)),
    recent,
  };
}

let cached: HomeSnapshot | null | undefined;

/** Synchronous read (cached). Returns null when missing/invalid or from another month. */
export function readSnapshot(): HomeSnapshot | null {
  if (cached !== undefined) return cached;
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    const parsed = raw ? (JSON.parse(raw) as HomeSnapshot) : null;
    cached = parsed && parsed.v === 1 ? parsed : null;
    // Different month: totals are stale, keep prefs only.
    if (cached && cached.month !== localMonth()) {
      cached = { ...cached, totals: { income: 0, expense: 0, balance: 0 }, todayExpense: 0 };
    } else if (cached && cached.day && cached.day !== localDate()) {
      cached = { ...cached, todayExpense: 0 };
    }
  } catch {
    cached = null;
  }
  return cached;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function clearFinancialPreview() {
  if (saveTimer) clearTimeout(saveTimer);
  cached = null;
  try {
    localStorage.removeItem(BOOT_KEY);
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch { /* private storage */ }
}

/** Debounced save (builds + writes at most once per 400 ms of quiet). */
export function saveSnapshot(make: () => HomeSnapshot): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const snap = make();
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
      savePrefs({ theme: snap.theme, fontSize: snap.fontSize });
    } catch {
      // quota / private mode: ignore, snapshot is only an optimisation
    }
  }, 400);
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

/** Used by "Reset app". */
export function clearLocalState(): void {
  clearFinancialPreview();
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(BOOT_KEY);
    localStorage.removeItem('hisabflow:voice-rules' + bookSuffix);
    localStorage.removeItem('hisabflow:entry-options' + bookSuffix);
    sessionStorage.removeItem('hisabflow:manual-draft' + bookSuffix);
  } catch {
    // ignore
  }
  cached = null;
}
