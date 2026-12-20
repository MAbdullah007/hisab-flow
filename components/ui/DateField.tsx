'use client';
import { useState, type ComponentPropsWithoutRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { displayDate } from '@/lib/date';

// Keep the native date picker for keyboard and touch access.
export function DateField({value, defaultValue, className, onChange, ...props}: ComponentPropsWithoutRef<'input'>) {
  const [day, setDay] = useState(String(defaultValue ?? ''));
  const iso = String(value ?? day);
  return <span className={'relative inline-flex min-w-0 items-center justify-between gap-1 focus-within:ring-2 focus-within:ring-emerald-500 '+(className ?? '')}>
    <span dir="ltr" className="whitespace-nowrap text-[13px]">{iso ? displayDate(iso) : '—'}</span>
    <CalendarDays size={15} aria-hidden="true" />
    <input {...props} type="date" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={iso}
      onClick={e=>{try {e.currentTarget.showPicker?.();} catch { /* default native action */ }}}
      onChange={e=>{setDay(e.target.value);onChange?.(e);}} />
  </span>;
}
