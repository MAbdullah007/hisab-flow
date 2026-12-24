'use client';

import { useMemo, useState } from 'react';
import { categoryLabel } from '@/lib/categories';
import { lockText } from '@/components/more/lock-text';
import { monthData } from './month-data';
import { db } from '@/lib/db';
import { toastError } from '@/lib/ui/toast';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import { DynamicIcon } from '@/lib/icons';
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
  const showDay = selected !== '' && selected.startsWith(month);
  const dayTot = totals.get(day) ?? { income: 0, expense: 0 };
  const close = () => { select(''); setOpen(false); };
  const iconOf = (id?: number) => {
    const c = id != null ? catById.get(id) : undefined;
    const root = c?.parentId != null ? catById.get(c.parentId) : c;
    return { icon: c?.icon || root?.icon || 'Tag', color: c?.color || root?.color || '#64748b' };
  };
  const longDay = new Date(day + 'T12:00:00').toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  return <>
    {empty && <button className="grid size-11 place-items-center text-emerald-600" aria-label={t('add.calendar')}
      onClick={() => { select(''); setOpen(true); }}><CalendarDays size={21} /></button>}
    {open && <Sheet open size="screen" className="md:max-w-4xl!" onClose={close} title={t('add.calendar')}
      footer={showDay
        ? <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white md:hidden"
            onClick={() => { close(); shell.openAdd({ defaultDate: day }); }}>+ {lockText('addThisDay')}</button>
        : <>
          <p className="mb-1 text-center text-xs font-semibold">{t('home.monthTotals')}</p>
          <div className="mb-3 grid grid-cols-3 gap-1 text-center text-xs">
            {(['income','expense','balance'] as const).map(k => <div key={k}>{t('common.' + k)}
              <strong dir="ltr" className="block break-all">{m.money(k === 'balance' ? sum.income - sum.expense : sum[k])}</strong>
            </div>)}
          </div>
          <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white"
            onClick={() => { close(); shell.openAdd({ defaultDate: day }); }}>+ {t('home.addOn')} {displayDate(day)}</button>
        </>}>
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,340px)] md:gap-6">
      {/* month grid: hidden on phones while one day is open */}
      <div className={showDay ? 'hidden md:block' : ''}>
      <div className="flex justify-center"><MonthSwitcher value={month} onChange={onChange} /></div>
      <div className="grid grid-cols-7 gap-1.5 text-center" dir="ltr">
        {Array.from({length:7},(_,i) => <span key={i} className="pb-1 text-xs text-slate-500 dark:text-slate-400">{new Date(2023,0,i+1).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en',{weekday:'short'})}</span>)}
        {Array.from({length: first},(_,i) => <span key={'pad'+i} />)}
        {Array.from({length: daysInMonth(month)},(_,i) => {
          const key = month + '-' + String(i+1).padStart(2,'0');
          const row = totals.get(key);
          const over = daily > 0 && !!row?.expense && row.expense > daily;
          const tint = m.hidden || !row ? 'bg-slate-50 dark:bg-slate-800/60'
            : row.expense && daily > 0 ? over ? 'bg-rose-100/80 dark:bg-rose-950/70' : 'bg-emerald-50 dark:bg-emerald-950/60'
            : row.expense ? 'bg-rose-100/80 dark:bg-rose-950/70' : 'bg-emerald-50 dark:bg-emerald-950/60';
          return <button key={key} type="button" onClick={() => select(key)} aria-pressed={showDay && key === day} data-day={key} aria-label={displayDate(key)}
            className={tint + ' flex h-[68px] flex-col items-center justify-between rounded-lg px-0.5 pt-1.5 pb-1 active:scale-95 aria-pressed:ring-2 aria-pressed:ring-emerald-600 md:h-20'}>
            <span className={'text-[15px] leading-5 ' + (key === today ? 'grid size-6 place-items-center rounded-full bg-emerald-600 font-semibold text-white' : 'font-medium')}>{i+1}</span>
            <span className="flex w-full flex-col items-center leading-3">
              {!!row?.income && <span className="max-w-full truncate text-[10px] font-medium text-emerald-700 dark:text-emerald-400">{tiny(row.income)}</span>}
              {!!row?.expense && <span className="max-w-full truncate text-[10px] font-medium text-rose-700 dark:text-rose-300">{tiny(row.expense)}</span>}
              {!row?.expense && marks.includes(key) && <span className="text-[10px] text-emerald-700 dark:text-emerald-400">✓</span>}
            </span>
          </button>;
        })}
      </div>
      {daily > 0 && <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
        <p>{t('home.dayLimit')}: <b dir="ltr">{m.money(daily)}</b></p>
        <p className="flex gap-4"><span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-rose-200 dark:bg-rose-900" />{lockText('overBudget')}</span>
          <span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-emerald-100 dark:bg-emerald-900" />{lockText('withinBudget')}</span></p>
      </div>}
      </div>
      {/* one day: its entries, like a short list page */}
      <section aria-label={displayDate(day)} className={showDay ? '' : 'hidden md:block'}>
        <div className="flex items-center gap-1 border-b border-slate-100 pb-2 dark:border-slate-800">
          <button type="button" onClick={() => select('')} aria-label={lockText('backToMonth')}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-slate-700 active:bg-slate-100 md:hidden dark:text-slate-200 dark:active:bg-slate-800">
            <ArrowLeft size={21} className="rtl:-scale-x-100" />
          </button>
          <h3 className="min-w-0 flex-1 truncate font-semibold"><bdi>{longDay}</bdi></h3>
          <span className="shrink-0 text-end text-xs leading-4">
            {!!dayTot.expense && <span className="block text-rose-700 dark:text-rose-300">{lockText('dayTotal')}: <b dir="ltr">{m.money(dayTot.expense)}</b></span>}
            {!!dayTot.income && <span className="block text-emerald-700 dark:text-emerald-300">{lockText('dayIncome')}: <b dir="ltr">{m.money(dayTot.income)}</b></span>}
          </span>
        </div>
        {dayRows.length === 0
          ? <div className="py-6 text-center text-sm text-slate-500">
              <p>{lockText('dayEmpty')}</p>
              {day <= today && <button aria-pressed={marks.includes(day)} onClick={toggleDay} className="mt-3 min-h-11 w-full rounded-xl bg-slate-100 aria-pressed:text-emerald-600 dark:bg-slate-800">{marks.includes(day) ? '✓ ' : ''}{t('home.noSpend')}</button>}
            </div>
          : <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {dayRows.map(tx => {
              const cat = tx.categoryId != null ? catById.get(tx.categoryId) : undefined;
              const label = cat ? categoryLabel(cat, data.categories, lang) : t('common.' + tx.type);
              const ic = iconOf(tx.categoryId);
              return <li key={tx.id}><button type="button" onClick={() => shell.openAdd({ editingTx: tx })}
                className="flex min-h-16 w-full items-center gap-3 py-2 text-start active:bg-slate-50 dark:active:bg-slate-800">
                <span className="grid size-10 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: ic.color }}>
                  <DynamicIcon name={tx.type === 'transfer' ? 'ArrowLeftRight' : ic.icon} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{tx.title || label}</span>
                  <span className="block truncate text-xs text-slate-500">{label}{tx.time ? ' · ' + tx.time : ''}{tx.description ? ' · ' + tx.description : ''}</span>
                </span>
                <strong dir="ltr" className={'shrink-0 ' + (tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-300' : tx.type === 'expense' ? 'text-rose-700 dark:text-rose-300' : '')}>
                  {m.hidden ? '••••' : (tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : '') + m.money(tx.amount)}
                </strong>
              </button></li>;
            })}
          </ul>}
        <button className="mt-2 min-h-11 w-full rounded-xl text-sm font-semibold text-emerald-700 active:bg-slate-50 dark:text-emerald-300 dark:active:bg-slate-800"
          onClick={() => { close(); shell.openHistory({ day }); }}>{t('home.viewDay')} <span aria-hidden className="inline-block rtl:-scale-x-100">›</span></button>
        <button className="mt-1 hidden w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white md:block"
          onClick={() => { close(); shell.openAdd({ defaultDate: day }); }}>+ {lockText('addThisDay')}</button>
      </section>
      </div>
    </Sheet>}
  </>;
}
