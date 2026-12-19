'use client';

// Amount keypad (no system keyboard), shown only while the amount is being typed:
//   7 8 9 ⌫ / 4 5 6 + / 1 2 3 − / 000 0 . ✓
// Long-press ⌫ clears. Keys are >= 44 px, use touch-manipulation (no double-tap zoom delay).

import React, { memo, useRef } from 'react';
import { Check, ChevronRight, Delete, Minus, Plus } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { ICON_STROKE } from './ui';

const KEYS = ['7', '8', '9', 'back', '4', '5', '6', '+', '1', '2', '3', '-', '000', '0', '.', 'ok'] as const;

export const Keypad = memo(function Keypad({
  onKey,
  onSubmit,
  submitLabel,
  busy,
  next = false,
}: {
  onKey: (key: string) => void;
  onSubmit: () => void;
  submitLabel: string;
  busy?: boolean;
  /** main key moves on ("Next ›") instead of saving */
  next?: boolean;
}) {
  const t = useT();
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleared = useRef(false);

  const base =
    'flex select-none touch-manipulation items-center justify-center rounded-2xl text-xl font-semibold transition-[transform,background-color] duration-100 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 h-[clamp(44px,6.4dvh,54px)]';

  return (
    <div className="grid grid-cols-4 gap-1.5" dir="ltr">
      {KEYS.map((k) => {
        if (k === 'ok') {
          return (
            <button
              key={k}
              type="button"
              onClick={onSubmit}
              disabled={busy}
              className={`${base} flex-col gap-0 bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700 active:bg-emerald-700 disabled:opacity-60`}
            >
              {next ? (
                <ChevronRight className="h-5 w-5 rtl:-scale-x-100" strokeWidth={2.25} aria-hidden="true" />
              ) : (
                <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
              )}
              <span className="max-w-full truncate px-1 text-[12px] font-bold leading-tight">{submitLabel}</span>
            </button>
          );
        }
        if (k === 'back') {
          return (
            <button
              key={k}
              type="button"
              aria-label={t('add.keyBackspace')}
              className={`${base} bg-slate-200/80 text-slate-700 active:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:active:bg-slate-700`}
              onPointerDown={() => {
                cleared.current = false;
                clearTimer.current = setTimeout(() => {
                  cleared.current = true;
                  onKey('clear');
                }, 500);
              }}
              onPointerUp={() => clearTimer.current && clearTimeout(clearTimer.current)}
              onPointerLeave={() => clearTimer.current && clearTimeout(clearTimer.current)}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (cleared.current) {
                  cleared.current = false;
                  return;
                }
                onKey('back');
              }}
            >
              <Delete className="h-6 w-6" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          );
        }
        if (k === '+' || k === '-') {
          return (
            <button
              key={k}
              type="button"
              aria-label={k === '+' ? t('add.keyPlus') : t('add.keyMinus')}
              onClick={() => onKey(k)}
              className={`${base} bg-slate-200/80 text-slate-700 active:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:active:bg-slate-700`}
            >
              {k === '+' ? (
                <Plus className="h-6 w-6" strokeWidth={ICON_STROKE} aria-hidden="true" />
              ) : (
                <Minus className="h-6 w-6" strokeWidth={ICON_STROKE} aria-hidden="true" />
              )}
            </button>
          );
        }
        return (
          <button
            key={k}
            type="button"
            onClick={() => onKey(k)}
            className={`${base} tabular-nums bg-white text-slate-900 ring-1 ring-slate-200 active:bg-slate-100 dark:bg-slate-900 dark:text-white dark:ring-slate-700 dark:active:bg-slate-800 ${
              k === '000' ? 'text-lg' : ''
            }`}
          >
            {k}
          </button>
        );
      })}
    </div>
  );
});
