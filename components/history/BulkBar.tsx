'use client';

// Multi-select mode UI: a top bar ("3 selected", Select all, close) and a bottom action bar
// (Delete, Category, Account, Date, Duplicate). Used by Home and History.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CopyPlus, Layers, Shapes, Trash2, Wallet, X } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { useT } from '@/lib/i18n';
import type { Transaction } from '@/lib/types';
import { AccountPickerSheet, CategoryPickerSheet, DatePickerSheet } from './Pickers';
import { bulkDelete, bulkDuplicate, bulkPatch } from './tx-actions';

export function useSelection() {
  const [ids, setIds] = useState<Set<number>>(() => new Set());
  const start = useCallback((tx: Transaction) => {
    if (tx.id == null) return;
    setIds(new Set([tx.id]));
  }, []);
  const toggle = useCallback((tx: Transaction) => {
    if (tx.id == null) return;
    const id = tx.id;
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const setMany = useCallback((list: Transaction[], on: boolean) => {
    setIds((prev) => {
      const next = new Set(prev);
      for (const t of list) {
        if (t.id == null) continue;
        if (on) next.add(t.id);
        else next.delete(t.id);
      }
      return next;
    });
  }, []);
  const clear = useCallback(() => setIds(new Set()), []);
  return { ids, selecting: ids.size > 0, start, toggle, setMany, clear };
}

type Picker = null | 'category' | 'account' | 'date';

export function BulkBar({
  data,
  selected,
  onClear,
  onSelectAll,
  selectAllLabel,
  allSelected,
}: {
  data: AppData;
  selected: Transaction[];
  onClear: () => void;
  onSelectAll?: () => void;
  selectAllLabel?: string;
  allSelected?: boolean;
}) {
  const t = useT();
  const [picker, setPicker] = useState<Picker>(null);
  const [busy, setBusy] = useState(false);
  const n = selected.length;

  // Hide the bottom nav + FAB while selecting (the action bar takes its place).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.selecting = '1';
    return () => {
      delete root.dataset.selecting;
    };
  }, []);

  // Back button / Escape leaves selection mode.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !picker) onClear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClear, picker]);

  const types = useMemo(() => {
    const s = new Set<'expense' | 'income'>();
    for (const tx of selected) if (tx.type === 'expense' || tx.type === 'income') s.add(tx.type);
    return (['expense', 'income'] as const).filter((x) => s.has(x));
  }, [selected]);

  const run = async (fn: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await fn();
      if (ok) onClear();
    } finally {
      setBusy(false);
      setPicker(null);
    }
  };

  const actions = [
    { id: 'delete', icon: Trash2, label: t('common.delete'), danger: true, onClick: () => run(() => bulkDelete(selected)) },
    { id: 'category', icon: Shapes, label: t('home.bulkCategory'), disabled: types.length === 0, onClick: () => setPicker('category') },
    { id: 'account', icon: Wallet, label: t('home.bulkAccount'), onClick: () => setPicker('account') },
    { id: 'date', icon: CalendarDays, label: t('home.bulkDate'), onClick: () => setPicker('date') },
    { id: 'dup', icon: CopyPlus, label: t('home.bulkDuplicate'), onClick: () => run(() => bulkDuplicate(selected)) },
  ];

  return (
    <>
      <div
        className="fixed inset-x-0 top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="max-w-3xl mx-auto h-14 px-2 flex items-center gap-1">
          <button
            type="button"
            onClick={onClear}
            aria-label={t('home.exitSelect')}
            className="w-11 h-11 rounded-2xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <span className="flex-1 text-[15px] font-semibold" aria-live="polite">
            {t('home.nSelected', { n })}
          </span>
          {onSelectAll && (
            <button
              type="button"
              onClick={onSelectAll}
              className="h-11 px-3 rounded-2xl inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <Layers className="w-4 h-4" strokeWidth={1.75} />
              {allSelected ? t('home.selectNone') : selectAllLabel ?? t('home.selectAll')}
            </button>
          )}
        </div>
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="max-w-3xl mx-auto grid grid-cols-5 px-1 py-1.5">
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={busy || n === 0 || a.disabled}
              onClick={a.onClick}
              className={`flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-2xl text-[12px] font-medium disabled:opacity-40 active:scale-95 transition
                ${a.danger ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}
            >
              <a.icon className="w-5 h-5" strokeWidth={1.75} />
              <span className="leading-tight text-center">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      {picker === 'category' && (
        <CategoryPickerSheet
          open
          onClose={() => setPicker(null)}
          categories={data.categories}
          types={types}
          title={t('home.bulkCategoryTitle', { n })}
          onPick={(cat) => {
            if (!cat || cat.id == null) return;
            const id = cat.id;
            void run(() => bulkPatch(selected, { categoryId: id }, (tx) => tx.type === cat.type));
          }}
        />
      )}
      {picker === 'account' && (
        <AccountPickerSheet
          open
          onClose={() => setPicker(null)}
          accounts={data.accounts}
          title={t('home.bulkAccountTitle', { n })}
          onPick={(acc) => {
            if (!acc || acc.id == null) return;
            const id = acc.id;
            void run(() => bulkPatch(selected, { accountId: id }, (tx) => tx.type !== 'transfer' || tx.toAccountId !== id));
          }}
        />
      )}
      {picker === 'date' && (
        <DatePickerSheet
          open
          onClose={() => setPicker(null)}
          title={t('home.bulkDateTitle', { n })}
          initial={selected[0]?.date}
          onPick={(date) => void run(() => bulkPatch(selected, { date }))}
        />
      )}
    </>
  );
}
