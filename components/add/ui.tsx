'use client';

// Small building blocks shared by the Add sheet, Voice sheet and Bulk add.

import React, { useCallback, useEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import type { AppData } from '@/lib/app-data';

export const ICON_STROKE = 1.75;

/** Money formatter bound to the user's currency + number format. */
export function moneyFmt(data: AppData) {
  const cur = data.settings?.currency || 'Rs';
  const fmt = data.settings?.numberFormat ?? 'pk';
  return (n: number, hidden = false) => formatMoney(n, cur, hidden, fmt);
}

/** Keep numbers LTR inside RTL text. */
export function Num({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={`tabular-nums [unicode-bidi:isolate] ${className}`}>
      {children}
    </span>
  );
}

/** Header row for an in-sheet sub page ("Sab categories", "Account chuno"). */
export function SubHeader({
  title,
  onBack,
  backLabel,
  action,
}: {
  title: React.ReactNode;
  onBack: () => void;
  backLabel: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 pb-3">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="-ms-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <ChevronLeft className="h-6 w-6 rtl:rotate-180" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
      <h3 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h3>
      {action}
    </div>
  );
}

/** Segmented control (type switch, Diya/Liya). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  options: { id: T; label: string; tone?: 'neutral' | 'green' | 'blue' | 'amber' }[];
  onChange: (v: T) => void;
  ariaLabel: string;
  size?: 'md' | 'sm';
}) {
  const toneOn: Record<string, string> = {
    neutral: 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
    green: 'bg-emerald-600 text-white',
    blue: 'bg-sky-600 text-white',
    amber: 'bg-amber-500 text-slate-950',
  };
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="flex w-full min-w-0 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={`min-w-0 flex-1 truncate rounded-xl px-1 font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              size === 'sm' ? 'h-9 text-[13px]' : 'h-10 text-[13px] min-[360px]:text-sm'
            } ${on ? `${toneOn[o.tone ?? 'neutral']} shadow-sm` : 'text-slate-600 active:bg-slate-200 dark:text-slate-300 dark:active:bg-slate-700'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Rounded pill button (Date, Account, Note, Receipt). */
export function Pill({
  icon,
  label,
  active,
  onClick,
  ariaLabel,
  className = '',
  children,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`relative inline-flex h-11 min-w-0 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-[0.98] ${
        active
          ? 'border-emerald-500/60 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950/50 dark:text-emerald-200'
          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
      } ${className}`}
    >
      <span className="shrink-0" aria-hidden="true">
        {icon}
      </span>
      <span className="max-w-[9.5rem] truncate">{label}</span>
      {children}
    </button>
  );
}

/**
 * Long-press helper: returns props for a button. `onLong` fires after `ms` while held;
 * a normal tap calls `onTap`. Moving the finger > 10 px cancels (so scrolling a chip row works).
 */
export function useLongPress(onTap: () => void, onLong: () => void, ms = 380) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const tapRef = useRef(onTap);
  const longRef = useRef(onLong);
  useEffect(() => {
    tapRef.current = onTap;
    longRef.current = onLong;
  }, [onTap, onLong]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        longRef.current();
      }, ms);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return;
      if (Math.abs(e.clientX - start.current.x) > 10 || Math.abs(e.clientY - start.current.y) > 10) {
        clear();
        start.current = null;
      }
    },
    onPointerUp: clear,
    onPointerCancel: () => {
      clear();
      start.current = null;
    },
    onPointerLeave: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      tapRef.current();
    },
  };
}

/** Accessible on/off switch (mirrors in RTL). */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'
      }`}
    >
      <span
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow motion-safe:transition-[inset-inline-start] duration-150 ${checked ? 'start-[1.375rem]' : 'start-0.5'}`}
      />
    </button>
  );
}
