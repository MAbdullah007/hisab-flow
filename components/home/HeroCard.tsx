'use client';

// Hero: today's spend (big), month spent/earned, safe-to-spend when a monthly budget exists, mic chip.

import React, { useMemo } from 'react';
import { Mic } from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { localDate, localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import type { HomePreview } from '@/lib/use-app-data';
import { Amount, daysInMonth, useMoney } from './helpers';

export function HeroCard({ data, preview, month }: { data: AppData; preview: HomePreview | null; month: string }) {
  const t = useT();
  const shell = useShell();
  const m = useMoney(data.settings);
  const current = month === localMonth();

  const stats = useMemo(() => {
    if (!data.ready && preview && current) {
      return { today: preview.todayExpense, expense: preview.monthExpense, income: preview.monthIncome };
    }
    const today = localDate();
    let todaySpend = 0;
    let expense = 0;
    let income = 0;
    const spendDays = new Set<string>();
    for (const tx of data.transactions) {
      if (!tx.date.startsWith(month)) continue;
      if (tx.type === 'expense') {
        expense += tx.amount;
        spendDays.add(tx.date);
        if (tx.date === today) todaySpend += tx.amount;
      } else if (tx.type === 'income') income += tx.amount;
    }
    return { today: todaySpend, expense, income, spendDays: spendDays.size };
  }, [data.ready, data.transactions, preview, current, month]);

  const budget = data.budgets.find((b) => b.categoryId === null)?.amount ?? 0;
  const day = new Date().getDate();
  const dim = daysInMonth(month);
  const daysLeft = Math.max(1, dim - day + 1);
  const remaining = budget - stats.expense;
  const perDay = Math.floor(remaining / daysLeft);
  // forecast only once there is enough of a pattern (>= 5 spending days), otherwise it is a wild guess
  const enoughData = ((stats as { spendDays?: number }).spendDays ?? 0) >= 5;
  const projected = current && day >= 5 && enoughData && stats.expense > 0 ? Math.round((stats.expense / day) * dim) : 0;

  const big = current ? stats.today : stats.expense;
  const bigText = Math.abs(big) >= 1e6 ? m.compact(big) : m.money(big);

  return (
    <section
      aria-label={t('home.heroLabel')}
      className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
            {current ? t('home.todaySpent') : t('home.monthSpent')}
          </div>
          <Amount className="block mt-0.5 text-[34px] min-[380px]:text-[38px] leading-tight font-bold tracking-tight text-slate-900 dark:text-white">
            {bigText}
          </Amount>
        </div>
        {current && (
          <button
            type="button"
            onClick={() => shell.openVoice({ autoStart: true })}
            className="shrink-0 h-10 ps-3 pe-3.5 rounded-full inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 text-[13px] font-semibold active:scale-95 transition"
          >
            <Mic className="w-4 h-4" strokeWidth={1.75} />
            {t('home.speakChip')}
          </button>
        )}
      </div>

      {/* Income · Expense · Balance for the month, always side by side */}
      <div className="mt-4 grid grid-cols-3 gap-2" aria-label={t('common.thisMonth')}>
        {[
          { k: 'income', v: stats.income, c: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
          { k: 'expense', v: stats.expense, c: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40' },
          {
            k: 'balance',
            v: stats.income - stats.expense,
            c: stats.income - stats.expense < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white',
            bg: 'bg-slate-50 dark:bg-slate-800/60',
          },
        ].map((x) => (
          <div key={x.k} className={`min-w-0 rounded-2xl px-2.5 py-2 ${x.bg}`}>
            <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{t(`common.${x.k}`)}</div>
            <Amount className={`block truncate text-[15px] font-bold ${x.c}`}>
              {Math.abs(x.v) >= 1e6 ? m.compact(x.v) : m.money(x.v)}
            </Amount>
          </div>
        ))}
      </div>

      {current && budget > 0 && data.ready && (
        <div
          className={`mt-3 rounded-2xl px-3.5 py-2.5 text-[14px] font-medium ${
            remaining > 0
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {remaining > 0 ? (
            <>
              {t('home.safeToSpendPre')} <Amount className="font-bold">{m.money(perDay)}</Amount> {t('home.safeToSpendPost')}
            </>
          ) : (
            <>
              {t('home.overBudgetPre')} <Amount className="font-bold">{m.money(-remaining)}</Amount> {t('home.overBudgetPost')}
            </>
          )}
        </div>
      )}

      {projected > 0 && data.ready && (
        <p className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">
          {t('home.forecastPre')} <Amount className="font-semibold text-slate-700 dark:text-slate-200">~{m.money(projected)}</Amount>{' '}
          {t('home.forecastPost')}
        </p>
      )}
    </section>
  );
}
