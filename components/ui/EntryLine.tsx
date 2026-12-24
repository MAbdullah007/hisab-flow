'use client';
// One plain entry line (no swipe): coloured category circle, title, small line, amount.
// Used by the Calendar day list and the Charts drill-down, so both look the same.
// Home and History use TxRow, which adds swipe and select on top of the same look.
import type { ReactNode } from 'react';
import { DynamicIcon } from '@/lib/icons';

export function EntryLine({ icon, color, title, sub, amount, tone = 'none', onClick }: {
  icon: string; color: string; title: string; sub?: ReactNode; amount: ReactNode;
  tone?: 'in' | 'out' | 'none'; onClick: () => void;
}) {
  const toneCls = tone === 'in' ? 'text-emerald-700 dark:text-emerald-300' : tone === 'out' ? 'text-rose-700 dark:text-rose-300' : '';
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 py-2 text-start active:bg-slate-50 dark:active:bg-slate-800">
      <span className="grid size-10 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: color }}>
        <DynamicIcon name={icon} className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{sub}</span>}
      </span>
      <strong dir="ltr" className={'shrink-0 font-semibold ' + toneCls}>{amount}</strong>
    </button>
  );
}
