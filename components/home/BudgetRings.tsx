'use client';

// Top 3 budgets by % used, as small rings. Only renders when budgets exist.

import React, { useMemo } from 'react';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { useT } from '@/lib/i18n';
import { Amount, useMoney } from './helpers';
import { categoryLabel } from '@/lib/categories';

function Ring({ pct, over }: { pct: number; over: boolean }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, pct));
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" className="-rotate-90">
      <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-slate-100 dark:stroke-slate-800" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - p)}
        className={over ? 'stroke-rose-500' : p >= 0.8 ? 'stroke-amber-500' : 'stroke-emerald-500'}
      />
    </svg>
  );
}

export function BudgetRings({ data, month }: { data: AppData; month: string }) {
  const t = useT();
  const shell = useShell();
  const m = useMoney(data.settings);

  const rows = useMemo(() => {
    if (!data.budgets.length) return [];
    const spentByCat = new Map<number, number>();
    let total = 0;
    for (const tx of data.transactions) {
      if (tx.type !== 'expense' || !tx.date.startsWith(month)) continue;
      total += tx.amount;
      if (tx.categoryId != null) spentByCat.set(tx.categoryId, (spentByCat.get(tx.categoryId) ?? 0) + tx.amount);
    }
    return data.budgets
      .filter((b) => b.amount > 0)
      .map((b) => {
        const spent = b.categoryId === null ? total : spentByCat.get(b.categoryId) ?? 0;
        const name =
          b.categoryId === null ? t('home.overallBudget') : categoryLabel(data.categories.find((c) => c.id === b.categoryId), data.categories) || '—';
        return { id: b.id ?? name, name, spent, amount: b.amount, pct: spent / b.amount };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 3);
  }, [data.budgets, data.transactions, data.categories, month, t]);

  if (!rows.length) return null;

  return (
    <section aria-label={t('home.budgets')}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">{t('home.budgets')}</h2>
        <button
          type="button"
          onClick={() => shell.openMore('budgets')}
          className="h-9 px-2 -me-2 rounded-xl text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"
        >
          {t('common.seeAll')}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {rows.map((r) => {
          const over = r.spent > r.amount;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => shell.openMore('budgets')}
              className="rounded-[20px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-col items-center text-center gap-1 active:scale-[0.98] transition"
              aria-label={`${r.name}: ${Math.round(r.pct * 100)}%`}
            >
              <div className="relative">
                <Ring pct={r.pct} over={over} />
                <span
                  dir="ltr"
                  className={`absolute inset-0 flex items-center justify-center text-[12px] font-bold tabular-nums ${over ? 'text-rose-600' : ''}`}
                >
                  {Math.round(r.pct * 100)}%
                </span>
              </div>
              <span className="w-full truncate text-[13px] font-medium">{r.name}</span>
              <Amount className="text-[12px] text-slate-500 dark:text-slate-400">
                {over ? `+${m.money(r.spent - r.amount)}` : m.money(r.amount - r.spent)}
              </Amount>
            </button>
          );
        })}
      </div>
    </section>
  );
}
