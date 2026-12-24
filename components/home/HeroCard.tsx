'use client';

// Hero: today's spend (big), month spent/earned, safe-to-spend when a monthly budget exists.
// Everything is reachable without stretching to the top corners:
//   swipe the card left/right = next/previous month (small ‹ › arrows stay next to the month label),
//   tap the big amount = hide/show amounts (tiny eye hint next to it).

import { monthData } from './month-data';
import React, { useMemo } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { formatNumber } from '@/lib/format';
import { localDate, localMonth } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { useSwipeX } from '@/lib/ui/swipe';
import type { HomePreview } from '@/lib/use-app-data';
import { Amount, daysInMonth, shiftMonth, useMoney } from './helpers';
import { MonthSwitcher } from './MonthSwitcher';

export function HeroCard({
  data,
  preview,
  month,
  onCalendar,
  onMonthChange,
  onToggleHidden,
}: {
  data: AppData;
  preview: HomePreview | null;
  month: string;
  onCalendar: () => void;
  onMonthChange: (ym: string) => void;
  onToggleHidden: () => void;
}) {
  const t = useT();
  const [expanded, setExpanded] = React.useState(false);
  const m = useMoney(data.settings);
  const now = localMonth();
  const current = month === now;
  const lang = useLang();
  // short: the tile also shows "Rs" after the label, and a long label pushed it off the edge
  const leftLabel = lang === 'ur' ? 'بچت' : lang === 'en' ? 'Balance' : 'Bacha';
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
    const { expense, income, byDay } = monthData(data.transactions, month);
    return { today: byDay.get(localDate()) ?? 0, expense, income, spendDays: byDay.size };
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
  const bigText = m.money(big);

  return (
    <section
      aria-label={t('home.heroLabel')}
      data-hf-current-month={current ? '' : undefined}
      {...swipe.handlers}
      className="[container-type:inline-size] rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 pb-3 pt-1 select-none [touch-action:pan-y]"
    >
      <div className="flex items-center justify-between gap-2 -me-2">
        <div className="text-[13px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {current ? t('home.todaySpent') : t('home.monthSpent')}
        </div>
        <MonthSwitcher onCalendar={onCalendar} value={month} onChange={onMonthChange} dense />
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
        <Amount className="min-w-0 overflow-x-auto no-scrollbar block hf-today leading-tight font-bold tracking-tight text-slate-900 dark:text-white">
          <span style={{fontSize: bigText.length > 11 ? "clamp(15px," + (129 / bigText.length) + "cqi,34px)" : undefined}}>{bigText}</span>
        </Amount>
        <EyeIcon className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {/* Show the currency once above. Never round different totals to the same lakh. */}
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} data-testid="totals" className={"mt-2 grid w-full gap-1 " + (expanded ? "grid-cols-1" : "grid-cols-3")} aria-label={[t('common.thisMonth'), t('common.income'),m.money(stats.income),t('common.expense'),m.money(stats.expense),leftLabel,m.money(stats.income-stats.expense)].join(' ')}>
        {(['income','expense','balance'] as const).map(key => {
          const n = key === 'balance' ? stats.income - stats.expense : stats[key];
          const text = hidden ? '••••' : formatNumber(n,m.fmt);
          const tone = key === 'income' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            : key === 'expense' || n < 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
            : 'bg-slate-100 dark:bg-slate-800';
          return <span key={key} className={'min-w-0 rounded-xl py-2 text-center [container-type:inline-size] '+(expanded ? 'flex items-center justify-between px-3 ' : 'block ')+tone}>
            <span className="block text-xs font-medium">{key === 'balance' ? leftLabel : t('common.'+key)} {!expanded && <small>{data.settings.currency}</small>}</span>
            <span dir="ltr" className="block hf-total mt-0.5 font-semibold tabular-nums"
              style={{fontSize:'clamp(12px,'+(153/Math.max(text.length,1))+'cqi,16px)'}}
              aria-label={m.money(n)}>{expanded ? m.money(n) : text}</span>
          </span>;
        })}
      </button>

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
