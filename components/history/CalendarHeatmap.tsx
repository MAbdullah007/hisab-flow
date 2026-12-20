'use client';

// Month calendar: each day shaded by spend, red dot when over the daily budget. Tap a day → its list.

import React, { useMemo } from 'react';
import type { AppData } from '@/lib/app-data';
import { localDate } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import type { Transaction } from '@/lib/types';
import { Amount, daysInMonth, localeOf, useMoney } from '@/components/home/helpers';

function weekdayNames(lang: ReturnType<typeof useLang>): string[] {
  // Monday first. 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => {
    try {
      return new Intl.DateTimeFormat(localeOf(lang), { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i));
    } catch {
      return 'MTWTFSS'[i];
    }
  });
}

export function CalendarHeatmap({
  data,
  month,
  txs,
  selectedDay,
  onPickDay,
}: {
  data: AppData;
  month: string;
  /** already filtered (type/category/account/search) entries */
  txs: Transaction[];
  selectedDay: string | null;
  onPickDay: (day: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const m = useMoney(data.settings);
  const today = localDate();
  const dim = daysInMonth(month);
  const [y, mo] = month.split('-').map(Number);
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7; // Monday = 0

  const { byDay, max, total } = useMemo(() => {
    const map = new Map<string, number>();
    let mx = 0;
    let sum = 0;
    for (const tx of txs) {
      if (tx.type !== 'expense' || !tx.date.startsWith(month)) continue;
      const v = (map.get(tx.date) ?? 0) + tx.amount;
      map.set(tx.date, v);
      sum += tx.amount;
      if (v > mx) mx = v;
    }
    return { byDay: map, max: mx, total: sum };
  }, [txs, month]);

  const budget = data.budgets.find((b) => b.categoryId === null)?.amount ?? 0;
  const dailyBudget = budget > 0 ? budget / dim : 0;
  const names = useMemo(() => weekdayNames(lang), [lang]);

  const shade = (v: number) => {
    if (!v || !max) return 'bg-slate-50 dark:bg-slate-800/50';
    const r = v / max;
    if (r > 0.75) return 'bg-emerald-600 text-white';
    if (r > 0.5) return 'bg-emerald-400 text-emerald-950';
    if (r > 0.25) return 'bg-emerald-200 text-emerald-950 dark:bg-emerald-800 dark:text-emerald-50';
    return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100';
  };

  return (
    <section className="rounded-[22px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
      <div className="grid grid-cols-7 gap-1 mb-1" aria-hidden="true">
        {names.map((n, i) => (
          <div key={i} className="text-center text-[12px] font-semibold text-slate-500 dark:text-slate-400">
            {n}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <div key={`e${i}`} />
        ))}
        {Array.from({ length: dim }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`;
          const v = byDay.get(d) ?? 0;
          const over = dailyBudget > 0 && v > dailyBudget;
          const future = d > today;
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              onClick={() => onPickDay(d)}
              aria-label={`${i + 1}: ${m.money(v)}${over ? ' · ' + t('home.overDaily') : ''}`}
              aria-pressed={selectedDay === d}
              className={`relative aspect-square min-h-[40px] rounded-xl flex items-center justify-center text-[13px] font-semibold tabular-nums transition-transform duration-100 active:scale-95 disabled:opacity-40
                ${shade(v)} ${selectedDay === d ? 'ring-2 ring-slate-900 dark:ring-white' : d === today ? 'ring-1 ring-emerald-500' : ''}`}
            >
              {i + 1}
              {over && <span className="absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-rose-500" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between text-[13px] text-slate-500 dark:text-slate-400">
        <span>
          {t('home.calendarTotal')} <Amount className="font-semibold text-slate-800 dark:text-slate-100">{m.money(total)}</Amount>
        </span>
        {dailyBudget > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" aria-hidden="true" />
            {t('home.overDaily')}
          </span>
        )}
      </div>
    </section>
  );
}
