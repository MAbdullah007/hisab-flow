'use client';

// Hand-written SVG charts (no chart library). Thin marks, rounded data ends, 2 px surface gaps,
// recessive axes, a text summary + table toggle on every chart card. Identity never by colour alone
// (legend with names + percentages; tables).

import React, { useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { useT } from '@/lib/i18n';
import type { AppSettings } from '@/lib/types';
import { Card, Money, money, mutedCls, smallCls, useWidth } from '@/components/more/ui';
import { niceMax, type Bucket, type CatSlice, type CompareRow } from './stats-data';

// Chart series colours (validated reference steps). Expense trend = blue, income = emerald.
export const SERIES = { expense: '#2370cd', expenseDark: '#338ced', income: '#059669', over: '#dc2626', up: '#e76624', down: '#2370cd' };

export function ChartCard({
  title,
  summary,
  table,
  children,
  extra,
}: {
  title: string;
  summary: React.ReactNode;
  table: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  const t = useT();
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="pt-1 text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          aria-label={showTable ? t('more.showChart') : t('more.showTable')}
          className="-me-2 -mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {showTable ? <BarChart3 className="h-4 w-4" strokeWidth={1.75} /> : <Table2 className="h-4 w-4" strokeWidth={1.75} />}
          {showTable ? t('more.chart') : t('more.table')}
        </button>
      </div>
      <p className={`mb-3 text-sm text-slate-700 dark:text-slate-300`}>{summary}</p>
      {showTable ? <div className="max-h-80 overflow-auto">{table}</div> : children}
      {extra}
    </Card>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (React.ReactNode)[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-200 dark:border-slate-800">
          {head.map((h, i) => (
            <th key={i} scope="col" className={`py-2 font-semibold text-slate-700 dark:text-slate-300 ${i === 0 ? 'text-start' : 'text-end'}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800/70">
            {r.map((c, j) => (
              <td key={j} className={`py-2 ${j === 0 ? 'text-start' : 'text-end tabular-nums'}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------- Donut ----------------

export function Donut({
  slices,
  total,
  selected,
  onSelect,
  settings,
  centerLabel,
}: {
  slices: CatSlice[];
  total: number;
  selected: string | null;
  onSelect: (key: string | null) => void;
  settings: AppSettings;
  centerLabel: string;
}) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const size = 200;
  const stroke = 26;
  const r = (size - stroke) / 2 - 2;
  const C = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0;
  const focus = hover ?? selected;
  const focused = slices.find((s) => s.key === focus);
  const offsets = slices.reduce<number[]>((arr, s, i) => {
    arr.push(i === 0 ? 0 : arr[i - 1] + slices[i - 1].pct * C);
    return arr;
  }, []);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-48 w-48 shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-100 dark:stroke-slate-800" />
          {slices.map((s, i) => {
            const len = Math.max(0, s.pct * C - gap);
            const off = offsets[i];
            const dim = focus != null && focus !== s.key;
            return (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={focus === s.key ? stroke + 4 : stroke}
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-off}
                opacity={dim ? 0.3 : 1}
                className="cursor-pointer transition-[opacity,stroke-width] duration-150"
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.key)}
                onPointerLeave={() => setHover(null)}
                onClick={() => onSelect(selected === s.key ? null : s.key)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center">
          <div>
            <div className={`${smallCls} ${mutedCls} line-clamp-1`}>{focused ? focused.name : centerLabel}</div>
            <Money settings={settings} value={focused ? focused.total : total} compact className="block text-xl font-bold text-slate-900 dark:text-white" />
            {focused && <div className={`${smallCls} ${mutedCls}`} dir="ltr">{Math.round(focused.pct * 100)}%</div>}
          </div>
        </div>
      </div>
      {/* legend = accessible controls */}
      <ul className="w-full min-w-0 flex-1 space-y-0.5" aria-label={t('more.legend')}>
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              aria-pressed={selected === s.key}
              onClick={() => onSelect(selected === s.key ? null : s.key)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.key)}
              onPointerLeave={() => setHover(null)}
              className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2 text-start text-sm ${
                selected === s.key ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              } ${selected != null && selected !== s.key ? 'opacity-60' : ''}`}
            >
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{s.name}</span>
              <span className="tabular-nums font-medium text-slate-900 dark:text-slate-100" dir="ltr">
                {Math.round(s.pct * 100)}%
              </span>
            </button>
          </li>
        ))}
      </ul>
      <span className="sr-only">{money(settings, total)}</span>
    </div>
  );
}

// ---------------- Trend bars ----------------

function barPath(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function TrendBars({
  buckets,
  kind,
  budgetLine,
  settings,
  labelFor,
}: {
  buckets: Bucket[];
  kind: 'expense' | 'income';
  budgetLine: number | null;
  settings: AppSettings;
  labelFor: (b: Bucket) => string;
}) {
  const t = useT();
  const [ref, width] = useWidth<HTMLDivElement>(320);
  const [active, setActive] = useState<number | null>(null);
  const H = 168;
  const top = 10;
  const bottom = 22;
  const plotH = H - top - bottom;
  const n = Math.max(1, buckets.length);
  const maxVal = niceMax(Math.max(...buckets.map((b) => b.total), budgetLine ?? 0));
  const slot = width / n;
  const barW = Math.max(2, Math.min(28, slot - Math.max(2, slot * 0.3)));
  const y = (v: number) => top + plotH - (v / maxVal) * plotH;
  const labelEvery = Math.max(1, Math.ceil(30 / slot));
  const base = kind === 'income' ? SERIES.income : SERIES.expense;
  const a = active != null ? buckets[active] : null;

  return (
    <div>
      <div className="mb-1 flex min-h-6 items-baseline justify-between gap-2 text-sm">
        {a ? (
          <>
            <span className="font-medium text-slate-800 dark:text-slate-200">{labelFor(a)}</span>
            <Money settings={settings} value={a.total} className="font-semibold text-slate-900 dark:text-white" />
          </>
        ) : (
          <span className={`${smallCls} ${mutedCls}`}>{t('more.tapBar')}</span>
        )}
      </div>
      <div ref={ref} className="relative w-full" dir="ltr" onPointerLeave={() => setActive(null)}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={t('more.trendAria')} className="block overflow-visible">
          {/* recessive grid: baseline + max */}
          <line x1={0} x2={width} y1={top + plotH} y2={top + plotH} className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
          <line x1={0} x2={width} y1={top} y2={top} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={2} y={top - 2} fontSize={12} className="fill-slate-500 dark:fill-slate-400">
            {money(settings, maxVal, { compact: true })}
          </text>
          {buckets.map((b, i) => {
            const h = (b.total / maxVal) * plotH;
            const x = i * slot + (slot - barW) / 2;
            const over = budgetLine != null && b.total > budgetLine;
            const dim = active != null && active !== i;
            return (
              <g key={b.key}>
                {b.total > 0 && <path d={barPath(x, top + plotH - h, barW, h)} fill={over ? SERIES.over : base} opacity={dim ? 0.45 : 1} />}
                {/* hit target: whole column */}
                <rect
                  x={i * slot}
                  y={0}
                  width={slot}
                  height={H}
                  fill="transparent"
                  onPointerEnter={() => setActive(i)}
                  onClick={() => setActive(active === i ? null : i)}
                />
                {(i % labelEvery === 0 || i === n - 1) && (i === n - 1 ? true : n - 1 - i >= labelEvery / 2) && (
                  <text x={i * slot + slot / 2} y={H - 5} fontSize={12} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400">
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
          {budgetLine != null && budgetLine > 0 && (
            <line x1={0} x2={width} y1={y(budgetLine)} y2={y(budgetLine)} stroke="#d97706" strokeWidth={2} strokeDasharray="5 4" pointerEvents="none" />
          )}
        </svg>
      </div>
      {budgetLine != null && budgetLine > 0 && (
        <div className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 ${smallCls} ${mutedCls}`}>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-5 border-t-2 border-dashed border-amber-600" aria-hidden="true" /> {t('more.dailyBudgetLine', { amount: money(settings, Math.round(budgetLine)) })}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ background: SERIES.over }} aria-hidden="true" /> {t('more.overDaily')}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------------- Compare (diverging) ----------------

export function CompareBars({ rows, settings, kind }: { rows: CompareRow[]; settings: AppSettings; kind: 'expense' | 'income' }) {
  const t = useT();
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.delta)));
  return (
    <div>
      <ul className="space-y-2.5">
        {rows.map((r) => {
          const w = (Math.abs(r.delta) / maxAbs) * 100;
          const up = r.delta > 0;
          return (
            <li key={r.key} className="grid grid-cols-[minmax(0,7rem)_1fr] items-center gap-2 sm:grid-cols-[minmax(0,10rem)_1fr]">
              <span className="truncate text-sm text-slate-800 dark:text-slate-200">{r.name}</span>
              <span className="grid grid-cols-2 items-center">
                {/* start half: decreases grow toward start */}
                <span className="flex h-5 justify-end border-e border-slate-300 dark:border-slate-600">
                  {!up && r.delta !== 0 && <span className="h-full rounded-s-[4px]" style={{ width: `${w}%`, background: SERIES.down }} />}
                </span>
                <span className="flex h-5 justify-start">
                  {up && <span className="h-full rounded-e-[4px]" style={{ width: `${w}%`, background: SERIES.up }} />}
                </span>
                <span className={`col-span-2 text-center ${smallCls} text-slate-700 dark:text-slate-300`}>
                  <Money settings={settings} value={r.delta} signed />
                  {r.prev > 0 && (
                    <span dir="ltr" className={`ms-1 ${mutedCls}`}>
                      ({r.delta > 0 ? '+' : ''}
                      {Math.round((r.delta / r.prev) * 100)}%)
                    </span>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 ${smallCls} ${mutedCls}`}>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: SERIES.up }} aria-hidden="true" /> {kind === 'expense' ? t('more.spentMore') : t('more.earnedMore')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: SERIES.down }} aria-hidden="true" /> {kind === 'expense' ? t('more.spentLess') : t('more.earnedLess')}
        </span>
      </div>
    </div>
  );
}
