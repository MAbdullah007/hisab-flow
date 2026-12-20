'use client';

// Hero: today's spend (big), month spent/earned, safe-to-spend when a monthly budget exists.
// Everything is reachable without stretching to the top corners:
//   swipe the card left/right = next/previous month (small ‹ › arrows stay next to the month label),
//   tap the big amount = hide/show amounts (tiny eye hint next to it).

import React, { useMemo } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { localDate, localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { useSwipeX } from '@/lib/ui/swipe';
import type { HomePreview } from '@/lib/use-app-data';
import { Amount, daysInMonth, shiftMonth, useMoney } from './helpers';
import { MonthSwitcher } from './MonthSwitcher';

export function HeroCard({
  data,
  preview,
  month,
  onMonthChange,
  onToggleHidden,
}: {
  data: AppData;
  preview: HomePreview | null;
  month: string;
  onMonthChange: (ym: string) => void;
  onToggleHidden: () => void;
}) {
  const t = useT();
  const m = useMoney(data.settings);
  const now = localMonth();
  const current = month === now;
  const swipe = useSwipeX({
    onPrev: () => onMonthChange(shiftMonth(month, -1)),
    onNext: () => {
      if (month < now) onMonthChange(shiftMonth(month, 1));
    },
  });
  const hidden = !!data.settings.hideBalances;
  const EyeIcon = hidden ? EyeOff : Eye;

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
      data-hf-current-month={current ? '' : undefined}
      {...swipe.handlers}
      className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 pb-3 pt-1 select-none [touch-action:pan-y]"
    >
      <div className="flex items-center justify-between gap-2 -me-2">
        <div className="text-[13px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {current ? t('home.todaySpent') : t('home.monthSpent')}
        </div>
        <MonthSwitcher value={month} onChange={onMonthChange} dense />
      </div>
      <button
        type="button"
        onClick={onToggleHidden}
        aria-label={hidden ? t('home.showAmounts') : t('home.hideAmounts')}
        aria-pressed={hidden}
        title={t('home.tapToHide')}
        data-hf-day=""
        className="-mt-1 max-w-full inline-flex items-center gap-2 rounded-xl text-start active:opacity-70 focus-visible:outline-2 focus-visible:outline-emerald-500"
      >
        <Amount className="block text-[34px] min-[380px]:text-[38px] leading-tight font-bold tracking-tight text-slate-900 dark:text-white">
          {bigText}
        </Amount>
        <EyeIcon className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {/* Income · Expense · Balance for the month: 3 boxes while the numbers fit, full-width rows when they are big */}
      {(() => {
        const bal = stats.income - stats.expense;
        const items = [
          { k: 'income', v: stats.income, c: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
          { k: 'expense', v: stats.expense, c: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40' },
          {
            k: 'balance',
            v: bal,
            c: bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white',
            bg: 'bg-slate-50 dark:bg-slate-800/60',
          },
        ].map((x) => ({ ...x, text: m.money(x.v) }));
        const fits = items.every((x) => m.compact(x.v).length <= 12);
        if (fits) {
          return (
            <div className="mt-1 grid grid-cols-3 gap-2" aria-label={t('common.thisMonth')}>
              {items.map((x) => (
                <div key={x.k} className={`min-w-0 rounded-2xl px-1 text-center py-2 ${x.bg}`}>
                  <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{t(`common.${x.k}`)}</div>
                  <Amount className={`block text-[clamp(11px,3.25vw,15px)] font-bold ${x.c}`}>{x.text.length > 9 ? m.compact(x.v) : x.text}</Amount>
                </div>
              ))}
            </div>
          );
        }
        return (
          <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-700/60 rounded-2xl bg-slate-50 dark:bg-slate-800/60" aria-label={t('common.thisMonth')}>
            {items.map((x) => (
              <div key={x.k} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-[14px] font-medium text-slate-600 dark:text-slate-300">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${x.k === 'income' ? 'bg-emerald-500' : x.k === 'expense' ? 'bg-rose-500' : 'bg-slate-400'}`}
                  />
                  {t(`common.${x.k}`)}
                </span>
                <Amount className={`text-[17px] font-bold tabular-nums ${x.c}`}>{x.text}</Amount>
              </div>
            ))}
          </div>
        );
      })()}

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
