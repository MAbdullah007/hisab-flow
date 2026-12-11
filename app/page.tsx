'use client';

import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  ListOrdered,
  PieChart,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react';
import { AddTransactionModal } from '@/components/AddTransactionModal';
import { ChartsView } from '@/components/ChartsView';
import { PinLockScreen } from '@/components/PinLockScreen';
import { RecordsView } from '@/components/RecordsView';
import { ReportsView } from '@/components/ReportsView';
import { SettingsView } from '@/components/SettingsView';
import { db, ensureSeeded } from '@/lib/db';
import type { Transaction } from '@/lib/types';

type Tab = 'records' | 'charts' | 'reports' | 'settings';

export default function MoneyTrackerApp() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('records');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    ensureSeeded().then(() => setReady(true));
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/hisab-flow/sw.js').catch(() => {});
    }
  }, []);

  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? [];
  const recurring = useLiveQuery(() => db.recurring.toArray(), []) ?? [];
  const settingsList = useLiveQuery(() => db.settings.toArray(), []);
  const settings = settingsList?.[0] ?? {
    currency: 'Rs',
    hideBalances: false,
    theme: 'system' as const,
    pinHash: null,
  };

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    }
  }, [settings.theme]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg">
            <Wallet className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-500">Loading Money Tracker...</p>
        </div>
      </div>
    );
  }

  if (settings.pinHash && !unlocked) {
    return (
      <PinLockScreen
        expectedHash={settings.pinHash}
        onUnlock={() => setUnlocked(true)}
      />
    );
  }

  const openAddModal = (dateStr?: string) => {
    setEditingTx(null);
    setDefaultDate(dateStr);
    setAddModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setDefaultDate(undefined);
    setAddModalOpen(true);
  };

  const navItems: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'records', label: 'Records', icon: <ListOrdered className="w-5 h-5" /> },
    { id: 'charts', label: 'Charts', icon: <PieChart className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 md:pb-10">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800/80">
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

          <button
            type="button"
            onClick={() => openAddModal()}
            className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold shadow-xs transition"
          >
            <Plus className="w-4 h-4" /> Add Entry
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-4 pt-4">
        {activeTab === 'records' && (
          <RecordsView
            transactions={transactions}
            categories={categories}
            accounts={accounts}
            budgets={budgets}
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
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 px-2 pb-safe">
        <div className="max-w-md mx-auto h-16 grid grid-cols-5 items-center">
          {navItems.slice(0, 2).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                activeTab === item.id
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}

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

          {navItems.slice(2).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                activeTab === item.id
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Add / Edit Transaction Modal */}
      <AddTransactionModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        categories={categories}
        accounts={accounts}
        transactions={transactions}
        currency={settings.currency}
        editingTx={editingTx}
        defaultDate={defaultDate}
      />
    </div>
  );
}
