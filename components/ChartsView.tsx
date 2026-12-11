'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCompactNumber, formatMoney } from '@/lib/db';
import { DynamicIcon } from '@/lib/icons';
import type { Category, Transaction } from '@/lib/types';

interface Props {
  transactions: Transaction[];
  categories: Category[];
  currency: string;
  hideBalances: boolean;
  onEditTx: (tx: Transaction) => void;
}

type RangeMode = 'week' | 'month' | 'year';

export function ChartsView({
  transactions,
  categories,
  currency,
  hideBalances,
  onEditTx,
}: Props) {
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [range, setRange] = useState<RangeMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [drillCatId, setDrillCatId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'amount' | 'date'>('amount');

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const rangeBounds = useMemo(() => {
    const y = cursorDate.getFullYear();
    const m = cursorDate.getMonth();
    if (range === 'year') {
      return {
        label: String(y),
        start: `${y}-01-01`,
        end: `${y}-12-31`,
      };
    }
    if (range === 'month') {
      const mm = String(m + 1).padStart(2, '0');
      const lastDay = new Date(y, m + 1, 0).getDate();
      const label = cursorDate.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });
      return {
        label,
        start: `${y}-${mm}-01`,
        end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
      };
    }
    // Week (Sun-Sat)
    const startDt = new Date(cursorDate);
    startDt.setDate(cursorDate.getDate() - cursorDate.getDay());
    const endDt = new Date(startDt);
    endDt.setDate(startDt.getDate() + 6);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    return {
      label: `${startDt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${endDt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
      start: fmt(startDt),
      end: fmt(endDt),
    };
  }, [cursorDate, range]);

  const filtered = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === txType &&
          t.date >= rangeBounds.start &&
          t.date <= rangeBounds.end
      ),
    [transactions, txType, rangeBounds]
  );

  const breakdown = useMemo(() => {
    const totals = new Map<number, number>();
    let grandTotal = 0;
    for (const tx of filtered) {
      if (tx.categoryId == null) continue;
      totals.set(tx.categoryId, (totals.get(tx.categoryId) ?? 0) + tx.amount);
      grandTotal += tx.amount;
    }
    const items = Array.from(totals.entries())
      .map(([catId, total]) => ({
        cat: catMap.get(catId),
        catId,
        total,
        pct: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
    return { items, grandTotal };
  }, [filtered, catMap]);

  const shiftRange = (delta: number) => {
    const d = new Date(cursorDate);
    if (range === 'year') d.setFullYear(d.getFullYear() + delta);
    else if (range === 'month') d.setMonth(d.getMonth() + delta);
    else d.setDate(d.getDate() + delta * 7);
    setCursorDate(d);
  };

  // Category Drill-down view
  if (drillCatId !== null) {
    const cat = catMap.get(drillCatId);
    const catItems = filtered
      .filter((t) => t.categoryId === drillCatId)
      .sort((a, b) =>
        sortBy === 'amount'
          ? b.amount - a.amount
          : b.date.localeCompare(a.date)
      );
    const catTotal = catItems.reduce((sum, t) => sum + t.amount, 0);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setDrillCatId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Charts
          </button>
          <span className="text-xs font-medium text-slate-500">
            {rangeBounds.label}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white"
              style={{ backgroundColor: cat?.color || '#64748b' }}
            >
              <DynamicIcon name={cat?.icon || 'Tag'} className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {cat?.name || 'Category'}
              </h2>
              <p className="text-xs text-slate-500">
                {catItems.length} transactions
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-slate-900 dark:text-white">
              {formatMoney(catTotal, currency, hideBalances)}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSortBy('amount')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              sortBy === 'amount'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            Sort by amount
          </button>
          <button
            type="button"
            onClick={() => setSortBy('date')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              sortBy === 'date'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            Sort by date
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {catItems.map((tx) => {
            const pct = catTotal > 0 ? Math.round((tx.amount / catTotal) * 100) : 0;
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onEditTx(tx)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tx.title}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      ({pct}%)
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{tx.date}</div>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatCompactNumber(tx.amount, hideBalances)}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // SVG Donut calculation
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTxType(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                txType === t
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
          {(['week', 'month', 'year'] as RangeMode[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                range === r
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Period Switcher */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-2xl px-3 py-2 border border-slate-200/70 dark:border-slate-800">
        <button
          type="button"
          onClick={() => shiftRange(-1)}
          className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {rangeBounds.label}
        </span>
        <button
          type="button"
          onClick={() => shiftRange(1)}
          className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Donut Chart Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-40 h-40 shrink-0">
          <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="transparent"
              stroke="currentColor"
              strokeWidth="18"
              className="text-slate-100 dark:text-slate-800"
            />
            {breakdown.items.map((item) => {
              const strokeDasharray = `${(item.pct / 100) * circumference} ${circumference}`;
              const strokeDashoffset = -((cumulativePct / 100) * circumference);
              cumulativePct += item.pct;
              return (
                <circle
                  key={item.catId}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="transparent"
                  stroke={item.cat?.color || '#64748b'}
                  strokeWidth="18"
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Total
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[100px]">
              {formatMoney(breakdown.grandTotal, currency, hideBalances)}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {breakdown.items.slice(0, 5).map((item) => (
            <div key={item.catId} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.cat?.color || '#64748b' }}
                />
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {item.cat?.name || 'Other'}
                </span>
              </div>
              <span className="font-semibold text-slate-500 ml-2">
                {item.pct.toFixed(1)}%
              </span>
            </div>
          ))}
          {breakdown.items.length === 0 && (
            <p className="text-xs text-slate-400 text-center sm:text-left">
              No {txType} data in this period.
            </p>
          )}
        </div>
      </div>

      {/* Category Breakdown List */}
      {breakdown.items.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {breakdown.items.map((item) => (
            <button
              key={item.catId}
              type="button"
              onClick={() => setDrillCatId(item.catId)}
              className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition text-left"
            >
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: item.cat?.color || '#64748b' }}
              >
                <DynamicIcon name={item.cat?.icon || 'Tag'} className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.cat?.name || 'Other'}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      {item.pct.toFixed(1)}%
                    </span>
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white ml-2">
                    {formatCompactNumber(item.total, hideBalances)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, item.pct)}%`,
                      backgroundColor: item.cat?.color || '#10b981',
                    }}
                  />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
