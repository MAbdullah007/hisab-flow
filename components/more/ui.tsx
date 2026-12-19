'use client';

// Small building blocks shared by Stats, More pages, Settings and Help (UI-C area only).
// Logical CSS (ps/pe/ms/me/start/end) everywhere so اردو RTL mirrors; amounts are always LTR.

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { formatCompact, formatMoney, type NumberFormat } from '@/lib/format';
import type { AppSettings } from '@/lib/types';
import { db } from '@/lib/db';
import { tryWrite } from '@/lib/ui/toast';
import { translate, useT } from '@/lib/i18n';

// ---------- money ----------

export function numFmt(settings: AppSettings): NumberFormat {
  return settings.numberFormat === 'intl' ? 'intl' : 'pk';
}

/** "Rs 1,50,000" honouring currency, hide-amounts and number format. */
export function money(settings: AppSettings, amount: number, opts: { compact?: boolean; noHide?: boolean } = {}) {
  const cur = settings.currency || 'Rs';
  if (settings.hideBalances && !opts.noHide) return `${cur} ••••`;
  if (opts.compact) {
    const body = formatCompact(Math.abs(amount), numFmt(settings));
    return `${amount < 0 ? '-' : ''}${cur} ${body}`;
  }
  return formatMoney(amount, cur, false, numFmt(settings));
}

/** Amount span: LTR isolated, tabular digits. */
export function Money({
  settings,
  value,
  compact,
  className = '',
  signed,
}: {
  settings: AppSettings;
  value: number;
  compact?: boolean;
  className?: string;
  /** prefix + for positive values */
  signed?: boolean;
}) {
  const text = money(settings, value, { compact });
  return (
    <span dir="ltr" className={`tabular-nums [unicode-bidi:isolate] ${className}`}>
      {signed && value > 0 && !settings.hideBalances ? '+' : ''}
      {text}
    </span>
  );
}

/** Parse a typed amount ("1,500" / "1500.5"). Returns NaN when invalid. */
export function parseAmount(s: string): number {
  const clean = s.replace(/[,\s]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!clean) return NaN;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// ---------- settings writes ----------

export async function updateSettings(settings: AppSettings, patch: Partial<AppSettings>): Promise<boolean> {
  const msg = translate('common.saveFailed');
  return tryWrite(async () => {
    if (settings.id != null) {
      await db.settings.update(settings.id, patch);
      return;
    }
    const first = await db.settings.toCollection().first();
    if (first?.id != null) await db.settings.update(first.id, patch);
  }, msg);
}

// ---------- haptics (guarded) ----------

export function buzz(settings: AppSettings | undefined, pattern: number | number[] = 10) {
  if (settings && settings.haptics === false) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}

// ---------- layout ----------

export const cardCls =
  'rounded-[22px] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
export const mutedCls = 'text-slate-600 dark:text-slate-400';
export const smallCls = 'text-[0.8125rem] leading-5';

export function Card({ className = '', children, ...rest }: React.HTMLAttributes<HTMLDivElement> & { ref?: React.Ref<HTMLDivElement> }) {
  return (
    <div className={`${cardCls} ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  onBack,
  action,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 pb-3">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={t('more.back')}
          className="-ms-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-500 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="h-6 w-6 rtl:-scale-x-100" strokeWidth={1.75} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className={`${smallCls} ${mutedCls} truncate`}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const btnVariant: Record<BtnVariant, string> = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-600/50',
  secondary:
    'bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
  ghost: 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950',
};

export function Btn({
  variant = 'primary',
  className = '',
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[0.9375rem] font-semibold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 ${btnVariant[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export const inputCls =
  'min-h-11 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500';

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className={`block ${smallCls} ${mutedCls}`}>{hint}</span>}
    </label>
  );
}

export function AmountInput({
  value,
  onChange,
  settings,
  autoFocus,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  settings: AppSettings;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className="relative" dir="ltr">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-base font-semibold text-slate-500">
        {settings.currency || 'Rs'}
      </span>
      <input
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        aria-label={ariaLabel}
        data-autofocus={autoFocus ? '' : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,٠-٩]/g, ''))}
        className={`${inputCls} pl-12 text-lg font-semibold tabular-nums`}
        placeholder="0"
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center gap-3 rounded-2xl py-2 text-start focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-medium text-slate-900 dark:text-slate-100">{label}</span>
        {description && <span className={`block ${smallCls} ${mutedCls}`}>{description}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[inset-inline-start] duration-150 ${
            checked ? 'start-[1.375rem]' : 'start-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  options: { value: T; label: React.ReactNode; aria?: string }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  size?: 'md' | 'lg';
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="flex gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/80"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.aria}
            onClick={() => onChange(o.value)}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 font-semibold transition focus-visible:outline-2 focus-visible:outline-emerald-500 ${
              size === 'lg' ? 'min-h-12 text-base' : 'min-h-10 text-sm'
            } ${
              active
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Progress ring. pct 0..1+ ; colour turns amber at 80 %, red over 100 %. */
export function Ring({
  pct,
  size = 64,
  stroke = 7,
  children,
  color,
  label,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  color?: string;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  const tone = color ?? (pct > 1 ? '#dc2626' : pct >= 0.8 ? '#d97706' : '#059669');
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-800" />
        {p > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
            className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-300"
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={`${cardCls} flex flex-col items-center px-6 py-8 text-center`}>
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
      {body && <p className={`mt-1 max-w-xs ${smallCls} ${mutedCls}`}>{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-1 pb-2 pt-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{children}</h2>
      {action}
    </div>
  );
}

/** Measured width of an element (ResizeObserver when available). */
export function useWidth<T extends HTMLElement>(fallback = 320): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setW(next);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return [ref, w];
}

/** Month labels "Dec 2026" in the current language (Intl guarded). */
export function monthLabel(ym: string, lang: string, short = false): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  try {
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-GB', {
      month: short ? 'short' : 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return ym;
  }
}

export function dayLabel(date: string, lang: string): string {
  const [y, m, d] = date.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'short' }).format(
      new Date(y, m - 1, d)
    );
  } catch {
    return date;
  }
}

export function daysInMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthDiff(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
}

/** Clamp a day-of-month to the month's length (31 -> 28 in Feb). */
export function clampDay(ym: string, day: number): number {
  return Math.max(1, Math.min(daysInMonth(ym), Math.round(day) || 1));
}

/** Simple <select> styled like inputs. */
export function Select({
  value,
  onChange,
  children,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  ariaLabel?: string;
}) {
  return (
    <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} appearance-auto`}>
      {children}
    </select>
  );
}
