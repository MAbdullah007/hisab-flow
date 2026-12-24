'use client';

import { useMemo, useRef, useState } from 'react';
import { categoryLabel } from '@/lib/categories';
import { lockText } from '@/components/more/lock-text';
import { monthData } from './month-data';
import { db } from '@/lib/db';
import { toastError } from '@/lib/ui/toast';
import { CalendarDays } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { localDate, displayDate } from '@/lib/date';
import { formatCompact } from '@/lib/format';
import { useT, useLang } from '@/lib/i18n';
import { MonthSwitcher } from './MonthSwitcher';
import { daysInMonth, useMoney } from './helpers';

export function CashCalendar({ data, month, onChange, empty, open, setOpen }: {
  empty: boolean; open: boolean; setOpen: (value: boolean) => void;
  data: AppData; month: string; onChange: (value: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const m = useMoney(data.settings);
  const [selected, select] = useState('');
  const dayRef = useRef<HTMLDivElement>(null);
  const today = localDate();
  const day = selected.startsWith(month) ? selected : today.startsWith(month) ? today : month + '-01';
  const totals = useMemo(() => {
    const result = new Map<string, { income: number; expense: number }>();
    if (open) for (const tx of monthData(data.transactions,month).items) {
      if (!tx.date.startsWith(month) || tx.type === 'transfer') continue;
      for (const key of [month, tx.date]) {
        const row = result.get(key) ?? { income: 0, expense: 0 };
        row[tx.type] += tx.amount;
        result.set(key, row);
      }
    }
    return result;
  }, [open, month, data.transactions]);
  const sum = totals.get(month) ?? { income: 0, expense: 0 };
  const first = new Date(month + '-01T12:00:00').getDay();
  const marks = data.settings.noSpend ?? [];
  const daily = (data.budgets.find(b => b.categoryId === null)?.amount ?? 0) / daysInMonth(month);
  const toggleDay = async () => {
    const id = data.settings.id;
    if (id == null) return;
    try {
      await db.settings.update(id, { noSpend: marks.includes(day) ? marks.filter(x => x !== day) : [...marks,day] });
    } catch { toastError(t('common.saveFailed')); }
  };
  const dayRows = useMemo(() => open
    ? data.transactions.filter(tx => tx.date === day).sort((a, b) => (b.time || '').localeCompare(a.time || '') || (b.createdAt ?? 0) - (a.createdAt ?? 0)).slice(0, 60)
    : [], [open, day, data.transactions]);
  const catById = useMemo(() => new Map(data.categories.map(c => [c.id, c])), [data.categories]);
  const tiny = (n: number) => m.hidden ? '••' : formatCompact(n, m.fmt);
  return <>
    {empty && <button className="grid size-11 place-items-center text-emerald-600" aria-label={t('add.calendar')}
      onClick={() => { select(''); setOpen(true); }}><CalendarDays size={21} /></button>}
    {open && <Sheet open size="screen" className="md:max-w-3xl!" onClose={() => { select(""); setOpen(false); }} title={t('add.calendar')}
      footer={<>
        <p className="text-center text-xs font-semibold mb-1">{t("home.monthTotals")}</p>
        <div className="grid grid-cols-3 gap-1 text-center text-xs mb-3">
          {(['income','expense','balance'] as const).map(k => <div key={k}>{t('common.' + k)}
            <strong dir="ltr" className="block break-all">{m.money(k === 'balance' ? sum.income - sum.expense : sum[k])}</strong>
          </div>)}
        </div>
        <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white"
          onClick={() => { select(""); setOpen(false); shell.openAdd({ defaultDate: day }); }}>+ {t('home.addOn')} {displayDate(day)}</button>
      </>}>
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:gap-5">
      <div>
      <div className="flex justify-center"><MonthSwitcher value={month} onChange={onChange} /></div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs" dir="ltr">
        {Array.from({length:7},(_,i) => <span key={i}>{new Date(2023,0,i+1).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en',{weekday:'short'})}</span>)}
        {Array.from({length: first},(_,i) => <span key={'pad'+i} />)}
        {Array.from({length: daysInMonth(month)},(_,i) => {
          const key = month + '-' + String(i+1).padStart(2,'0');
          const row = totals.get(key);
          const tint = m.hidden || !row ? 'bg-slate-50 dark:bg-slate-800'
            : row.expense && row.income ? 'bg-gradient-to-b from-emerald-100 to-rose-100 dark:from-emerald-950 dark:to-rose-950'
            : row.expense ? 'bg-rose-100 dark:bg-rose-950' : 'bg-emerald-100 dark:bg-emerald-950';
          return <button key={key} onClick={() => { select(key); requestAnimationFrame(() => dayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); }} aria-pressed={key === day} data-day={key} aria-label={displayDate(key)}
            className={tint + " flex min-h-14 flex-col items-center rounded-lg py-1 aria-pressed:ring-2 aria-pressed:ring-emerald-600"}>
            <b className={key === today ? 'text-blue-500' : ''}>{i+1}{!row?.expense && marks.includes(key) && ' ✓'}</b>
            {daily > 0 && !!row?.expense && <span className={row.expense > daily ? "h-1 w-5 rounded bg-rose-500" : "h-1 w-5 rounded bg-emerald-500"} />}
            {!!row?.income && <span className="text-[10px] leading-3 font-medium text-emerald-700 dark:text-emerald-400">{tiny(row.income)}</span>}
            {!!row?.expense && <span className="text-[10px] leading-3 font-medium text-rose-800 dark:text-rose-300">{tiny(row.expense)}</span>}
          </button>;
        })}
      </div>
      {daily > 0 && <p className="mt-3 text-center text-xs">{t('home.dayLimit')} · {m.money(daily)}</p>}
      {day <= today && !totals.get(day)?.expense && <button aria-pressed={marks.includes(day)} onClick={toggleDay} className="mt-2 min-h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800 aria-pressed:text-emerald-600">{marks.includes(day) ? '✓ ' : ''}{t('home.noSpend')}</button>}
      </div>
      <div ref={dayRef} className="scroll-mt-4 md:max-h-[calc(90dvh-220px)] md:overflow-y-auto">
      <section aria-label={displayDate(day)} className="mt-3 md:mt-12">
        {dayRows.length === 0
          ? <p className="py-3 text-center text-sm text-slate-500">{lockText('dayEmpty')}</p>
          : <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {dayRows.map(tx => {
              const cat = tx.categoryId != null ? catById.get(tx.categoryId) : undefined;
              const label = cat ? categoryLabel(cat, data.categories, lang) : t('common.' + tx.type);
              return <li key={tx.id}><button type="button" onClick={() => shell.openAdd({ editingTx: tx })}
                className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start active:bg-slate-50 dark:active:bg-slate-800">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{tx.title || label}</span>
                  <span className="block truncate text-xs text-slate-500">{label}{tx.time ? ' · ' + tx.time : ''}</span>
                </span>
                <strong dir="ltr" className={'shrink-0 text-sm ' + (tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-300' : tx.type === 'expense' ? 'text-rose-700 dark:text-rose-300' : '')}>
                  {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}{m.money(tx.amount)}
                </strong>
              </button></li>;
            })}
          </ul>}
      </section>
      <button className="mt-3 w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 text-sm"
        onClick={() => { select(""); setOpen(false); shell.openHistory({ day }); }}>
        <span className="flex justify-between font-semibold"><bdi>{displayDate(day)}</bdi><span className="text-emerald-700 dark:text-emerald-300">{t('home.viewDay')} <span aria-hidden className="inline-block rtl:-scale-x-100">›</span></span></span>
        <span className="grid grid-cols-2 gap-2 mt-2">
          {(['income','expense'] as const).map(k => <span key={k} className={k === 'income' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
            {t('common.'+k)}<strong className="block [overflow-wrap:anywhere]" dir="ltr">{m.money(totals.get(day)?.[k] ?? 0)}</strong>
          </span>)}
        </span>
      </button>
      </div>
      </div>
    </Sheet>}
  </>;
}
