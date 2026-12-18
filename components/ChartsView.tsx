'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCompactNumber, formatMoney } from '@/lib/db';
import { localDate } from '@/lib/date';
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
type ChartKind = 'donut' | 'cashflow' | 'trend';

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function ChartsView({
  transactions,
  categories,
  currency,
  hideBalances,
  onEditTx,
}: Props) {
  const [chartKind, setChartKind] = useState<ChartKind>('donut');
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
    const startDt = new Date(cursorDate);
    startDt.setDate(cursorDate.getDate() - cursorDate.getDay());
    const endDt = new Date(startDt);
    endDt.setDate(startDt.getDate() + 6);
    const fmt = (d: Date) => localDate(d);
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

  // Cash Flow (Monthly Income vs Expense for cursorDate's year)
  const yearlyCashFlow = useMemo(() => {
    const y = String(cursorDate.getFullYear());
    const buckets = SHORT_MONTHS.map((m) => ({ label: m, income: 0, expense: 0 }));
    for (const tx of transactions) {
      if (!tx.date.startsWith(y)) continue;
      const mIdx = parseInt(tx.date.slice(5, 7), 10) - 1;
      if (mIdx < 0 || mIdx > 11) continue;
      if (tx.type === 'income') buckets[mIdx].income += tx.amount;
      if (tx.type === 'expense') buckets[mIdx].expense += tx.amount;
    }
    const maxVal = Math.max(
      1,
      ...buckets.flatMap((b) => [b.income, b.expense])
    );
    return { buckets, maxVal, year: y };
  }, [transactions, cursorDate]);

  // Daily Trend for selected month/week
  const dailyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of filtered) {
      map.set(tx.date, (map.get(tx.date) ?? 0) + tx.amount);
    }
    const entries = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    const total = entries.reduce((s, e) => s + e[1], 0);
    const avg = entries.length > 0 ? total / entries.length : 0;
    return { entries, maxVal, total, avg };
  }, [filtered]);

  const shiftRange = (delta: number) => {
    const d = new Date(cursorDate);
    if (range === 'year') d.setFullYear(d.getFullYear() + delta);
    else if (range === 'month') d.setMonth(d.getMonth() + delta);
    else d.setDate(d.getDate() + delta * 7);
    setCursorDate(d);
  };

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

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  return (
    <div className="space-y-4">
      {/* Chart Type Switcher */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl">
        {[
          { id: 'donut', label: 'Categories' },
          { id: 'cashflow', label: 'Cash Flow' },
          { id: 'trend', label: 'Daily Trend' },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setChartKind(c.id as ChartKind)}
            className={`py-2 rounded-xl text-xs font-semibold transition ${
              chartKind === c.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Range Controls */}
      {chartKind !== 'cashflow' && (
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
                  range === r ? 'bg-emerald-500 text-white' : 'text-slate-500'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Period Switcher */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-2xl px-3 py-2 border border-slate-200/70 dark:border-slate-800">
        <button
          type="button"
          onClick={() =>
            chartKind === 'cashflow'
              ? setCursorDate((d) => new Date(d.getFullYear() - 1, 0, 1))
              : shiftRange(-1)
          }
          className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {chartKind === 'cashflow' ? yearlyCashFlow.year : rangeBounds.label}
        </span>
        <button
          type="button"
          onClick={() =>
            chartKind === 'cashflow'
              ? setCursorDate((d) => new Date(d.getFullYear() + 1, 0, 1))
              : shiftRange(1)
          }
          className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 1. DONUT CHART VIEW */}
      {chartKind === 'donut' && (
        <>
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
        </>
      )}

      {/* 2. CASH FLOW BAR CHART (Monthly Income vs Expense) */}
      {chartKind === 'cashflow' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Income vs Expense ({yearlyCashFlow.year})
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Income
              </span>
              <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Expense
              </span>
            </div>
          </div>

          <div className="h-44 flex items-end justify-between gap-1 pt-4 border-b border-slate-100 dark:border-slate-800">
            {yearlyCashFlow.buckets.map((b) => {
              const incH = Math.round((b.income / yearlyCashFlow.maxVal) * 100);
              const expH = Math.round((b.expense / yearlyCashFlow.maxVal) * 100);
              return (
                <div
                  key={b.label}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                >
                  <div className="w-full flex items-end justify-center gap-0.5 h-32">
                    <div
                      className="w-2 rounded-t bg-emerald-500 transition-all"
                      style={{ height: `${Math.max(b.income > 0 ? 4 : 0, incH)}%` }}
                    />
                    <div
                      className="w-2 rounded-t bg-rose-500 transition-all"
                      style={{ height: `${Math.max(b.expense > 0 ? 4 : 0, expH)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. DAILY TREND BAR/LINE CHART */}
      {chartKind === 'trend' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-slate-900 dark:text-white capitalize">
                Daily {txType} Trend
              </div>
              <div className="text-[11px] text-slate-400">
                Avg: {formatMoney(Math.round(dailyTrend.avg), currency, hideBalances)}/day
              </div>
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {formatMoney(dailyTrend.total, currency, hideBalances)}
            </div>
          </div>

          {dailyTrend.entries.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No {txType} data in this period.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {dailyTrend.entries.map(([d, val]) => {
                const pct = Math.round((val / dailyTrend.maxVal) * 100);
                return (
                  <div key={d} className="flex items-center gap-2.5 text-xs">
                    <span className="w-16 shrink-0 text-slate-500 font-medium">
                      {d.slice(5)}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          txType === 'income' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="w-20 text-right font-semibold text-slate-800 dark:text-slate-200">
                      {formatCompactNumber(val, hideBalances)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
