'use client';

// ‹ Dec 2026 › with a month/year picker sheet on tap. Shared by Home and History.

import React, { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { localMonth } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { monthLabel, monthName, shiftMonth } from './helpers';

function MonthSheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (ym: string) => void }) {
  const t = useT();
  const lang = useLang();
  const now = localMonth();
  const [year, setYear] = useState(() => Number(value.slice(0, 4)));
  const nowYear = Number(now.slice(0, 4));
  return (
    <Sheet open={open} onClose={onClose} title={t('home.pickMonth')}>
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={() => setYear((y) => y - 1)}
          aria-label={t('home.prevYear')}
          className="w-11 h-11 rounded-2xl flex items-center justify-center bg-slate-100 dark:bg-slate-800"
        >
          <ChevronLeft className="w-5 h-5 rtl:-scale-x-100" strokeWidth={1.75} />
        </button>
        <span dir="ltr" className="text-lg font-semibold tabular-nums">
          {year}
        </span>
        <button
          type="button"
          onClick={() => setYear((y) => Math.min(nowYear, y + 1))}
          disabled={year >= nowYear}
          aria-label={t('home.nextYear')}
          className="w-11 h-11 rounded-2xl flex items-center justify-center bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
        >
          <ChevronRight className="w-5 h-5 rtl:-scale-x-100" strokeWidth={1.75} />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 pb-2">
        {Array.from({ length: 12 }, (_, i) => {
          const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
          const future = ym > now;
          const active = ym === value;
          return (
            <button
              key={ym}
              type="button"
              disabled={future}
              onClick={() => onPick(ym)}
              aria-pressed={active}
              className={`h-12 rounded-2xl text-[15px] font-semibold transition-transform duration-100 active:scale-95 disabled:opacity-35
                ${active ? 'bg-emerald-600 text-white' : ym === now ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800'}`}
            >
              {monthName(i, lang)}
            </button>
          );
        })}
      </div>
      {value !== now && (
        <button
          type="button"
          onClick={() => onPick(now)}
          className="w-full mt-1 h-11 rounded-2xl text-sm font-semibold text-emerald-700 dark:text-emerald-400"
        >
          {t('home.backToThisMonth')}
        </button>
      )}
    </Sheet>
  );
}

export function MonthSwitcher({
  value,
  onChange,
  compact,
  onCalendar,
  dense,
}: {
  value: string;
  onChange: (ym: string) => void;
  compact?: boolean;
  /** small inline version (inside the Home summary card) */
  onCalendar?: () => void;
  dense?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const now = localMonth();
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={() => onChange(shiftMonth(value, -1))}
        aria-label={t('home.prevMonth')}
        className={`${dense ? 'w-9 h-10' : 'w-10 h-11'} rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900`}
      >
        <ChevronLeft className="w-5 h-5 rtl:-scale-x-100" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={onCalendar ?? (() => setOpen(true))}
        aria-label={onCalendar ? t("add.calendar") : t("home.pickMonth")}
        className={`${dense ? 'h-10 px-1 text-[13px] text-slate-600 dark:text-slate-300' : `h-11 px-2 ${compact ? 'text-[15px]' : 'text-[16px]'}`} rounded-xl font-semibold tracking-tight whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-900`}
      >
        {onCalendar && <CalendarDays size={15} className="inline me-1 text-emerald-600" />}{monthLabel(value, lang, true)}
      </button>
      <button
        type="button"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={value >= now}
        aria-label={t('home.nextMonth')}
        className={`${dense ? 'w-9 h-10' : 'w-10 h-11'} rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:opacity-30`}
      >
        <ChevronRight className="w-5 h-5 rtl:-scale-x-100" strokeWidth={1.75} />
      </button>
      {open && (
        <MonthSheet
          open
          onClose={() => setOpen(false)}
          value={value}
          onPick={(ym) => {
            onChange(ym);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
