'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  HelpCircle,
  ListOrdered,
  PieChart,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react';
import { AddTransactionModal } from '@/components/AddTransactionModal';
import { PinLockScreen } from '@/components/PinLockScreen';
import { RecordsView } from '@/components/RecordsView';
import { ConfirmHost } from '@/components/ui/ConfirmSheet';
import { Toaster } from '@/components/ui/Toaster';
import { db, ensureSeeded } from '@/lib/db';
import { RELOCK_AFTER_MS } from '@/lib/pin';
import type { Account, AppSettings, Category, Transaction } from '@/lib/types';
import { buildSnapshot, readSnapshot, savePrefs, saveSnapshot } from '@/lib/ui/snapshot';
import { registerServiceWorker } from '@/lib/ui/sw-register';
import { toastError } from '@/lib/ui/toast';

type Tab = 'records' | 'charts' | 'reports' | 'settings';

function TabSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-24 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 animate-pulse"
        />
      ))}
    </div>
  );
}

// Lazy tabs: loaded on first use, and preloaded in idle time after first paint.
const loadCharts = () => import('@/components/ChartsView');
const loadReports = () => import('@/components/ReportsView');
const loadSettings = () => import('@/components/SettingsView');
const loadGuide = () => import('@/components/GuideModal');
const ChartsView = dynamic(() => loadCharts().then((m) => m.ChartsView), { loading: TabSkeleton });
const ReportsView = dynamic(() => loadReports().then((m) => m.ReportsView), { loading: TabSkeleton });
const SettingsView = dynamic(() => loadSettings().then((m) => m.SettingsView), { loading: TabSkeleton });
const GuideModal = dynamic(() => loadGuide().then((m) => m.GuideModal));

const noopSubscribe = () => () => {};

const DEFAULT_SETTINGS: AppSettings = {
  currency: 'Rs',
  hideBalances: false,
  theme: 'system',
  pinHash: null,
};

function applyThemeColor(dark: boolean) {
  const color = dark ? '#020617' : '#ffffff';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
}

export default function MoneyTrackerApp() {
  const [dbReady, setDbReady] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('records');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [autoVoice, setAutoVoice] = useState(false);
  const [pendingOpen, setPendingOpen] = useState<null | { voice: boolean; date?: string }>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);
  const [unlocked, setUnlocked] = useState(false);
  const hiddenAt = useRef<number | null>(null);

  // undefined during prerender/hydration, null when no snapshot exists
  const snapshot = useSyncExternalStore(noopSubscribe, readSnapshot, () => undefined);

  useEffect(() => {
    let mounted = true;
    db.open()
      .then(() => ensureSeeded())
      .catch((err) => {
        console.error('[HisabFlow] DB open failed', err);
        toastError('Data load nahi hua. App band karke dobara kholein.');
      })
      .finally(() => {
        if (mounted) setDbReady(true);
      });
    registerServiceWorker();
    return () => {
      mounted = false;
    };
  }, []);

  const transactionsRaw = useLiveQuery<Transaction[] | undefined>(
    () => (dbReady ? db.transactions.toArray() : undefined),
    [dbReady]
  );
  const categoriesRaw = useLiveQuery<Category[] | undefined>(() => (dbReady ? db.categories.toArray() : undefined), [dbReady]);
  const accountsRaw = useLiveQuery<Account[] | undefined>(() => (dbReady ? db.accounts.toArray() : undefined), [dbReady]);
  const budgets = useLiveQuery(() => (dbReady ? db.budgets.toArray() : []), [dbReady]) ?? [];
  const debts = useLiveQuery(() => (dbReady ? db.debts.toArray() : []), [dbReady]) ?? [];
  const recurring = useLiveQuery(() => (dbReady ? db.recurring.toArray() : []), [dbReady]) ?? [];
  const settingsList = useLiveQuery<AppSettings[] | undefined>(() => (dbReady ? db.settings.toArray() : undefined), [dbReady]);

  const liveReady =
    transactionsRaw !== undefined &&
    categoriesRaw !== undefined &&
    accountsRaw !== undefined &&
    settingsList !== undefined;
  const snap = !liveReady && snapshot && !snapshot.hasPin ? snapshot : null;

  const transactions = useMemo(
    () => transactionsRaw ?? snap?.recent ?? [],
    [transactionsRaw, snap]
  );
  const categories = useMemo(() => categoriesRaw ?? snap?.categories ?? [], [categoriesRaw, snap]);
  const accounts = useMemo(() => accountsRaw ?? snap?.accounts ?? [], [accountsRaw, snap]);
  const settings: AppSettings = useMemo(() => {
    if (settingsList?.[0]) return settingsList[0];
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

  const preview = useMemo(
    () =>
      snap
        ? {
            summary: {
              income: snap.totals.income,
              expenses: snap.totals.expense,
              balance: snap.totals.balance,
            },
            balances: snap.balances,
          }
        : null,
    [snap]
  );

  // Save a tiny home snapshot for the next instant open.
  useEffect(() => {
    if (!liveReady || !settingsList?.[0]) return;
    const s = settingsList[0];
    saveSnapshot(() =>
      buildSnapshot({
        settings: s,
        transactions: transactionsRaw,
        accounts: accountsRaw,
        categories: categoriesRaw,
      })
    );
  }, [liveReady, settingsList, transactionsRaw, accountsRaw, categoriesRaw]);

  // Theme + font size (system theme follows the OS live).
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme !== 'light' && mq.matches);
      root.classList.toggle('dark', dark);
      root.style.colorScheme = dark ? 'dark' : 'light';
      applyThemeColor(dark);
    };
    apply();
    root.style.fontSize =
      settings.fontSize === 'sm' ? '14px' : settings.fontSize === 'lg' ? '18px' : '16px';
    savePrefs({ theme: settings.theme, fontSize: settings.fontSize || 'md' });
    if (settings.theme !== 'system') return;
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme, settings.fontSize]);

  const pinOn = liveReady ? !!settings.pinHash : !!snapshot?.hasPin;

  // Re-lock after > 60 s in the background.
  useEffect(() => {
    if (!pinOn) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current != null) {
        if (Date.now() - hiddenAt.current > RELOCK_AFTER_MS) {
          setUnlocked(false);
          setAddModalOpen(false);
        }
        hiddenAt.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pinOn]);

  // Home-screen shortcuts: ?action=add / ?action=voice
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action !== 'add' && action !== 'voice') return;
    params.delete('action');
    const qs = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the launch URL
    setPendingOpen({ voice: action === 'voice' });
  }, []);

  const locked = pinOn && !unlocked;

  // Open the add sheet only once live data is in (otherwise the form would reset when data arrives).
  useEffect(() => {
    if (!pendingOpen || !liveReady || locked) return;
    /* eslint-disable react-hooks/set-state-in-effect -- runs once when queued open meets loaded data */
    setEditingTx(null);
    setDefaultDate(pendingOpen.date);
    setAutoVoice(pendingOpen.voice);
    setAddModalOpen(true);
    setPendingOpen(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pendingOpen, liveReady, locked]);

  // Preload the other tabs when the browser is idle after first paint.
  useEffect(() => {
    if (!liveReady) return;
    const run = () => {
      void loadCharts();
      void loadReports();
      void loadSettings();
      void loadGuide();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(run, 800);
    return () => clearTimeout(t);
  }, [liveReady]);

  const openAddModal = useCallback(
    (dateStr?: string) => {
      if (!liveReady) {
        setPendingOpen({ voice: false, date: dateStr });
        return;
      }
      setEditingTx(null);
      setDefaultDate(dateStr);
      setAutoVoice(false);
      setAddModalOpen(true);
    },
    [liveReady]
  );

  const openEditModal = useCallback((tx: Transaction) => {
    setEditingTx(tx);
    setDefaultDate(undefined);
    setAutoVoice(false);
    setAddModalOpen(true);
  }, []);

  const hosts = (
    <>
      <ConfirmHost />
      <Toaster />
    </>
  );

  if (locked) {
    return (
      <>
        {liveReady ? (
          <PinLockScreen settings={settings} onUnlock={() => setUnlocked(true)} />
        ) : (
          <div className="fixed inset-0 z-50 bg-slate-950" />
        )}
        {hosts}
      </>
    );
  }

  const showData = liveReady || !!snap;

  const navItems: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'records', label: 'Records', icon: <ListOrdered className="w-5 h-5" /> },
    { id: 'charts', label: 'Charts', icon: <PieChart className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  const navButton = (item: (typeof navItems)[number]) => (
    <button
      key={item.id}
      type="button"
      onClick={() => setActiveTab(item.id)}
      aria-current={activeTab === item.id ? 'page' : undefined}
      className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
        activeTab === item.id ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
      }`}
    >
      {item.icon}
      <span>{item.label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 md:pb-10">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-950 border-b border-slate-200/70 dark:border-slate-800/80">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight">HisabFlow</span>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  activeTab === item.id
                    ? 'bg-slate-900 dark:bg-emerald-500 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900"
              title="Setup & User Guide"
              aria-label="Setup & User Guide"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => openAddModal()}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold shadow-xs transition"
            >
              <Plus className="w-4 h-4" /> Add Entry
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-4 pt-4">
        {!showData ? (
          <TabSkeleton />
        ) : (
          <>
            {activeTab === 'records' && (
              <RecordsView
                transactions={transactions}
                isLoading={false}
                preview={preview}
                categories={categories}
                accounts={accounts}
                budgets={budgets}
                debts={debts}
                currency={settings.currency}
                hideBalances={settings.hideBalances}
                onEditTx={openEditModal}
                onAddForDate={(d) => openAddModal(d)}
              />
            )}
            {activeTab === 'charts' && (
              <ChartsView
                transactions={transactions}
                categories={categories}
                currency={settings.currency}
                hideBalances={settings.hideBalances}
                onEditTx={openEditModal}
              />
            )}
            {activeTab === 'reports' && (
              <ReportsView
                transactions={transactions}
                categories={categories}
                accounts={accounts}
                budgets={budgets}
                debts={debts}
                recurring={recurring}
                currency={settings.currency}
                hideBalances={settings.hideBalances}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView categories={categories} settings={settings} />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-md mx-auto h-16 grid grid-cols-5 items-center">
          {navItems.slice(0, 2).map(navButton)}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openAddModal()}
              className="w-12 h-12 -mt-5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center active:scale-95 transition"
              aria-label="Add Transaction"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>
          {navItems.slice(2).map(navButton)}
        </div>
      </nav>

      {/* Add / Edit Transaction Modal */}
      {addModalOpen && (
        <AddTransactionModal
          open={addModalOpen}
          onClose={() => {
            setAddModalOpen(false);
            setAutoVoice(false);
          }}
          categories={categories}
          accounts={accounts}
          transactions={transactions}
          currency={settings.currency}
          editingTx={editingTx}
          defaultDate={defaultDate}
          autoStartVoice={autoVoice}
        />
      )}
      {guideOpen && <GuideModal open onClose={() => setGuideOpen(false)} />}
      {hosts}
    </div>
  );
}
