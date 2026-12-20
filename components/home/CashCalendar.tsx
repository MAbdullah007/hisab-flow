'use client';

import { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { localDate } from '@/lib/date';
import { formatCompact } from '@/lib/format';
import { useT, useLang } from '@/lib/i18n';
import { MonthSwitcher } from './MonthSwitcher';
import { daysInMonth, useMoney } from './helpers';

export function CashCalendar({ data, month, onChange }: {
  data: AppData; month: string; onChange: (value: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const m = useMoney(data.settings);
  const [open, setOpen] = useState(false);
  const [selected, select] = useState('');
  const today = localDate();
  const day = selected.startsWith(month) ? selected : today.startsWith(month) ? today : month + '-01';
  const totals = useMemo(() => {
    const result = new Map<string, { income: number; expense: number }>();
    if (open) for (const tx of data.transactions) {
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
  const tiny = (n: number) => m.hidden ? '••' : formatCompact(n, m.fmt);
  return <>
    <button className="ms-auto grid size-11 place-items-center text-emerald-600" aria-label={t('add.calendar')}
      onClick={() => { select(''); setOpen(true); }}><CalendarDays size={21} /></button>
    {open && <Sheet open size="screen" onClose={() => setOpen(false)} title={t('add.calendar')}
      footer={<>
        <div className="grid grid-cols-3 gap-1 text-center text-xs mb-3">
          {(['income','expense','balance'] as const).map(k => <div key={k}>{t('common.' + k)}
            <strong dir="ltr" className="block break-all">{m.money(k === 'balance' ? sum.income - sum.expense : sum[k])}</strong>
          </div>)}
        </div>
        <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white"
          onClick={() => { setOpen(false); shell.openAdd({ defaultDate: day }); }}>+ {t('add.addDay')} · {day}</button>
      </>}>
      <div className="flex justify-center"><MonthSwitcher value={month} onChange={onChange} /></div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs" dir="ltr">
        {Array.from({length:7},(_,i) => <span key={i}>{new Date(2023,0,i+1).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en',{weekday:'short'})}</span>)}
        {Array.from({length: first},(_,i) => <span key={'pad'+i} />)}
        {Array.from({length: daysInMonth(month)},(_,i) => {
          const key = month + '-' + String(i+1).padStart(2,'0');
          const row = totals.get(key);
          return <button key={key} onClick={() => select(key)} aria-pressed={key === day} aria-label={key}
            className="flex min-h-14 flex-col items-center rounded-lg bg-slate-50 py-1 dark:bg-slate-800 aria-pressed:ring-2 aria-pressed:ring-emerald-500">
            <b>{i+1}</b>
            {!!row?.income && <span className="text-[10px] break-all text-emerald-700 dark:text-emerald-400">+{tiny(row.income)}</span>}
            {!!row?.expense && <span className="text-[10px] break-all text-rose-600 dark:text-rose-400">−{tiny(row.expense)}</span>}
          </button>;
        })}
      </div>
      <button className="mt-3 w-full py-3 rounded-xl border border-slate-300 text-sm"
        onClick={() => { setOpen(false); shell.openHistory({ day }); }}>
        {day} › <span dir="ltr">+{m.money(totals.get(day)?.income ?? 0)} / −{m.money(totals.get(day)?.expense ?? 0)}</span>
      </button>
    </Sheet>}
  </>;
}
