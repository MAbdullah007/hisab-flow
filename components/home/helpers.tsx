'use client';

// Small shared helpers for Home + History (money display, day labels, grouping, haptics).

import React, { useMemo } from 'react';
import { addDays, localDate, parseLocalDate } from '@/lib/date';
import { formatCompact, formatMoney, type NumberFormat } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import type { AppSettings, Transaction } from '@/lib/types';

export function useMoney(settings: AppSettings) {
  const fmt: NumberFormat = settings.numberFormat === 'intl' ? 'intl' : 'pk';
  const currency = settings.currency || 'Rs';
  const hidden = !!settings.hideBalances;
  return useMemo(
    () => ({
      fmt,
      currency,
      hidden,
      money: (n: number) => formatMoney(n, currency, hidden, fmt),
      /** never hidden (used inside copy the user asked to see, e.g. a toast) */
      plain: (n: number) => formatMoney(n, currency, false, fmt),
      compact: (n: number) => (hidden ? `${currency} ••••` : `${currency} ${formatCompact(n, fmt)}`),
    }),
    [fmt, currency, hidden]
  );
}

/** Amount text that always stays LTR (also inside اردو RTL layouts). */
export function Amount({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={`tabular-nums [unicode-bidi:isolate] whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

export function localeOf(lang: Lang): string {
  return lang === 'ur' ? 'ur-PK' : 'en-PK';
}

function safeFormat(d: Date, lang: Lang, opts: Intl.DateTimeFormatOptions, fallback: string): string {
  try {
    if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return fallback;
    return new Intl.DateTimeFormat(localeOf(lang), opts).format(d);
  } catch {
    return fallback;
  }
}

/** "December 2026" (localised). */
export function monthLabel(ym: string, lang: Lang, short = false): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return safeFormat(d, lang, { month: short ? 'short' : 'long', year: 'numeric' }, ym);
}

export function monthName(monthIndex: number, lang: Lang): string {
  return safeFormat(new Date(2024, monthIndex, 1), lang, { month: 'short' }, String(monthIndex + 1));
}

/** "Mon, 14 Dec" */
export function dateLabel(date: string, lang: Lang, withYear = false): string {
  return safeFormat(
    parseLocalDate(date),
    lang,
    { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) },
    date
  );
}

/** Aaj / Kal / "Mon, 14 Dec" */
export function dayTitle(
  date: string,
  lang: Lang,
  t: (k: string) => string,
  today: string = localDate()
): string {
  if (date === today) return t('common.today');
  if (date === addDays(today, -1)) return t('common.yesterday');
  return dateLabel(date, lang, date.slice(0, 4) !== today.slice(0, 4));
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function daysInMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Newest first: date, then time, then createdAt. */
export function compareTxDesc(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const ta = a.time || '';
  const tb = b.time || '';
  if (ta !== tb) return ta < tb ? 1 : -1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}

export interface DayGroup {
  date: string;
  items: Transaction[];
  expense: number;
  income: number;
}

/** Input must be sorted newest first. */
export function groupByDay(sorted: Transaction[]): DayGroup[] {
  const out: DayGroup[] = [];
  let cur: DayGroup | null = null;
  for (const tx of sorted) {
    if (!cur || cur.date !== tx.date) {
      cur = { date: tx.date, items: [], expense: 0, income: 0 };
      out.push(cur);
    }
    cur.items.push(tx);
    if (tx.type === 'expense') cur.expense += tx.amount;
    else if (tx.type === 'income') cur.income += tx.amount;
  }
  return out;
}

/** Short vibration, only if supported and the user has not turned haptics off. */
export function haptic(settings: AppSettings | undefined, pattern: number | number[] = 10): void {
  if (settings && settings.haptics === false) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
