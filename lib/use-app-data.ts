'use client';

// Builds the one AppData object every screen receives.
// First paint comes from the localStorage snapshot (lib/ui/snapshot.ts) so numbers show instantly;
// data.ready flips to true once every Dexie live query has answered.
// If IndexedDB cannot open (some private modes), the app runs on in-memory defaults instead of crashing.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { localDate, localMonth } from './date';
import { requestedBook, activeBook } from './books';
import { computeAccountBalances, db, ensureSeeded } from '@/lib/db';
import type { AppData } from '@/lib/app-data';
import type {
  Account,
  AppSettings,
  Bill,
  Budget,
  Category,
  Committee,
  DebtRecord,
  RecurringRule,
  Transaction,
} from '@/lib/types';
import { buildSnapshot, readSnapshot, saveSnapshot, type HomeSnapshot } from '@/lib/ui/snapshot';

export const DEFAULT_SETTINGS: AppSettings = {
  profileName: 'My Wallet',
  currency: 'Rs',
  hideBalances: false,
  theme: 'system',
  fontSize: 'md',
  pinHash: null,
  numberFormat: 'pk',
  haptics: true,
  backupReminders: true,
  voiceLang: 'en-IN',
  dismissedCards: {},
};

// Used only when IndexedDB is unavailable, so the screens still have something sensible to show.
const MEMORY_CATEGORIES: Category[] = [
  { id: 1, name: 'Food & Dining', type: 'expense', icon: 'Utensils', color: '#f59e0b' },
  { id: 2, name: 'Tea & Snacks', type: 'expense', icon: 'Coffee', color: '#f97316' },
  { id: 3, name: 'Groceries', type: 'expense', icon: 'ShoppingCart', color: '#10b981' },
  { id: 4, name: 'Bills & Utilities', type: 'expense', icon: 'Zap', color: '#eab308' },
  { id: 5, name: 'Transport', type: 'expense', icon: 'Car', color: '#06b6d4' },
  { id: 6, name: 'Fuel', type: 'expense', icon: 'Fuel', color: '#6366f1' },
  { id: 7, name: 'Other Expense', type: 'expense', icon: 'Tag', color: '#64748b' },
  { id: 8, name: 'Salary', type: 'income', icon: 'Briefcase', color: '#10b981' },
  { id: 9, name: 'Other Income', type: 'income', icon: 'Coins', color: '#14b8a6' },
];
const MEMORY_ACCOUNTS: Account[] = [
  { id: 1, name: 'Cash', type: 'cash', openingBalance: 0, includeInNetWorth: true, icon: 'Wallet', color: '#10b981' },
];

/** What the hero can show before live data arrives. */
export interface HomePreview {
  monthIncome: number;
  monthExpense: number;
  todayExpense: number;
  month: string;
}

export interface AppDataState {
  data: AppData;
  /** true when there is something real to render (live data or a snapshot) */
  showData: boolean;
  /** PIN is set (from live settings, or from the snapshot before live data) */
  pinOn: boolean;
  /** IndexedDB failed: running on in-memory defaults */
  dbUnavailable: boolean;
  /** snapshot-only totals for the hero while data.ready is false */
  preview: HomePreview | null;
  snapshot: HomeSnapshot | null | undefined;
}

const noopSubscribe = () => () => {};
const EMPTY: never[] = [];

function idbMissing(): boolean {
  try {
    return typeof indexedDB === 'undefined' || indexedDB == null;
  } catch {
    return true;
  }
}

// Keep each readonly transaction short so a tap to save can acquire a write lock.
// Dexie liveQuery observes the ranges and retries if concurrent writes affect them.
async function readLedger() {
  const rows: Transaction[] = [];
  let key: number | undefined;
  for (;;) {
    const page: Transaction[] = await (key === undefined ? db.transactions.toCollection()
      : db.transactions.where(':id').above(key)).limit(4096).toArray();
    rows.push(...page);
    if (page.length < 4096) return rows;
    key = page[page.length-1].id!;
  }
}

export function useAppData(): AppDataState {
  const [firstPage, setFirstPage] = useState<{
    rows: Transaction[];
    preview: HomePreview;
    days: Map<string, {income:number;expense:number}>;
  } | null | undefined>();
  const [dbReady, setDbReady] = useState(false);
  const [dbUnavailable, setDbUnavailable] = useState(false);

  // undefined during prerender/hydration, null when no snapshot exists
  const snapshot = useSyncExternalStore(noopSubscribe, readSnapshot, () => undefined);

  useEffect(() => {
    if (requestedBook != null && !activeBook) return;
    let mounted = true;
    if (idbMissing()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time capability check on mount
      setDbUnavailable(true);
      return;
    }
    db.open()
      .then(() => ensureSeeded())
      .then(() => {
        if (mounted) setDbReady(true);
        void db.trash.where('deletedAt').below(Date.now() - 30 * 86400000).delete().catch(() => {});
      })
      .catch((err) => {
        console.error('[HisabFlow] DB open failed', err);
        if (mounted) setDbUnavailable(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const on = dbReady && !dbUnavailable;
  const categories = useLiveQuery<Category[] | undefined>(() => (on ? db.categories.toArray() : undefined), [on]);
  const accounts = useLiveQuery<Account[] | undefined>(() => (on ? db.accounts.toArray() : undefined), [on]);
  const budgets = useLiveQuery<Budget[] | undefined>(() => (on ? db.budgets.toArray() : undefined), [on]);
  const debts = useLiveQuery<DebtRecord[] | undefined>(() => (on ? db.debts.toArray() : undefined), [on]);
  const recurring = useLiveQuery<RecurringRule[] | undefined>(() => (on ? db.recurring.toArray() : undefined), [on]);
  const bills = useLiveQuery<Bill[] | undefined>(() => (on ? db.bills.toArray() : undefined), [on]);
  const committees = useLiveQuery<Committee[] | undefined>(() => (on ? db.committees.toArray() : undefined), [on]);
  const settingsList = useLiveQuery<AppSettings[] | undefined>(() => (on ? db.settings.toArray() : undefined), [on]);

  // Load the small tables first. A manual draft can open before history arrives.
  const entryReady = !!(accounts?.length && categories?.length && settingsList?.[0]);
  const coreLoaded = !!(accounts && categories && settingsList);
  useEffect(() => {
    if (!coreLoaded) return;
    let active = true;
    // Keep the initial preview current until the complete query takes over.
    const refresh = () => db.transaction('r', db.transactions, db.summaries, async () => {
      const month = localMonth();
      const rows = await db.transactions.where('date').between(month+'-01',month+'-31',true,true).reverse().limit(30).toArray();
      if (!rows.length) return null;
      const dates = [...new Set([localDate(), ...rows.map(r => r.date)])];
      const [total, ...byDay] = await db.summaries.bulkGet(['month:'+month,...dates.map(d=>'day:'+d)]);
      if (!total) return null;
      const days = new Map(dates.map((d,i) => [d,byDay[i] ?? {income:0,expense:0}]));
      return {rows,days,preview:{month,monthIncome:total.income,monthExpense:total.expense,todayExpense:days.get(localDate())?.expense ?? 0}};
    }).then(page => {if (active) setFirstPage(page);}, () => {if (active) setFirstPage(null);});
    void refresh();
    const onSave = () => { void refresh(); };
    window.addEventListener('hf-draft-saved',onSave);
    return () => {active = false; window.removeEventListener('hf-draft-saved',onSave);};
  },[coreLoaded]);
  const canReadLedger = coreLoaded && firstPage !== undefined;
  const transactions = useLiveQuery<Transaction[] | undefined>(
    () => canReadLedger ? readLedger() : undefined,
    [canReadLedger]
  );
  const liveReady =
    transactions !== undefined &&
    categories !== undefined &&
    accounts !== undefined &&
    budgets !== undefined &&
    debts !== undefined &&
    recurring !== undefined &&
    bills !== undefined &&
    committees !== undefined &&
    settingsList !== undefined;

  const ready = liveReady || dbUnavailable;
  // Money data from the snapshot is used only when no PIN is set (the snapshot stores none then).
  const snap = requestedBook != null && !activeBook ? null : !ready && snapshot && !snapshot.hasPin ? snapshot : null;

  const settings: AppSettings = useMemo(() => {
    const live = settingsList?.[0];
    if (live) return { ...DEFAULT_SETTINGS, ...live, dismissedCards: live.dismissedCards ?? {} };
    if (snapshot)
      return {
        ...DEFAULT_SETTINGS,
        profileName: snapshot.profileName,
        currency: snapshot.currency,
        hideBalances: snapshot.hideBalances,
        theme: snapshot.theme,
        fontSize: snapshot.fontSize,
      };
    return DEFAULT_SETTINGS;
  }, [settingsList, snapshot]);

  // Settings, category and reminder changes do not affect the ledger.
  const liveBalances = useMemo(
    () => (accounts && transactions ? computeAccountBalances(accounts, transactions) : new Map<number, number>()),
    [accounts, transactions]
  );

  const data: AppData = useMemo(() => {
    if (dbUnavailable) {
      return {
        ready: true,
        transactions: EMPTY,
        categories: MEMORY_CATEGORIES,
        accounts: MEMORY_ACCOUNTS,
        budgets: EMPTY,
        debts: EMPTY,
        recurring: EMPTY,
        bills: EMPTY,
        committees: EMPTY,
        settings,
        balances: new Map([[1, 0]]),
      };
    }
    if (liveReady) {
      return {
        ready: true,
        transactions,
        categories,
        accounts,
        budgets,
        debts,
        recurring,
        bills,
        committees,
        settings,
        balances: liveBalances,
      };
    }
    const balances = new Map<number, number>();
    if (snap) for (const [k, v] of Object.entries(snap.balances)) balances.set(Number(k), v);
    return {
      ready: false,
      entryReady,
      previewDays: firstPage?.days,
      transactions: firstPage?.rows ?? snap?.recent ?? EMPTY,
      categories: categories ?? snap?.categories ?? EMPTY,
      accounts: accounts ?? snap?.accounts ?? EMPTY,
      budgets: EMPTY,
      debts: EMPTY,
      recurring: EMPTY,
      bills: EMPTY,
      committees: EMPTY,
      settings,
      balances,
    };
  }, [
    dbUnavailable,
    liveBalances,
    firstPage,
    entryReady,
    liveReady,
    transactions,
    categories,
    accounts,
    budgets,
    debts,
    recurring,
    bills,
    committees,
    settings,
    snap,
  ]);

  const preview: HomePreview | null = useMemo(
    () =>
      snap
        ? {
            monthIncome: snap.totals.income,
            monthExpense: snap.totals.expense,
            todayExpense: snap.todayExpense ?? 0,
            month: snap.month,
          }
        : null,
    [snap]
  );

  const hasEntries = !!transactions?.length;
  useEffect(() => {
    if (hasEntries && navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
  }, [hasEntries]);

  // Save a tiny home snapshot for the next instant open.
  useEffect(() => {
    if (!liveReady || !settingsList?.[0]) return;
    const s = settingsList[0];
    saveSnapshot(() =>
      buildSnapshot({ settings: s, transactions, accounts, categories, balances: liveBalances })
    );
  }, [liveReady, settingsList, transactions, accounts, categories, liveBalances]);

  const pinOn = settingsList?.[0] ? !!settings.pinHash : !!snapshot?.hasPin;

  return {
    data,
    showData: ready || !!firstPage || !!snap,
    pinOn,
    dbUnavailable,
    preview: !ready && firstPage ? firstPage.preview : preview,
    snapshot,
  };
}
