'use client';

import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Search,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { db, formatCompactNumber, formatMoney } from '@/lib/db';
import { DynamicIcon } from '@/lib/icons';
import type { Account, Budget, Category, Transaction } from '@/lib/types';

interface Props {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  currency: string;
  hideBalances: boolean;
  onEditTx: (tx: Transaction) => void;
  onAddForDate: (date: string) => void;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatDayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
  return `${MONTH_NAMES[m - 1]} ${d} · ${weekday}`;
}

export function RecordsView({
  transactions,
  categories,
  accounts,
  budgets,
  currency,
  hideBalances,
  onEditTx,
  onAddForDate,
}: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-11
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const accMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const overallBudget = useMemo(
    () => budgets.find((b) => b.categoryId === null)?.amount ?? 0,
    [budgets]
  );

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.date.startsWith(monthPrefix))
        .sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.createdAt - a.createdAt
        ),
    [transactions, monthPrefix]
  );

  const summary = useMemo(() => {
    let expenses = 0;
    let income = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') expenses += tx.amount;
      else if (tx.type === 'income') income += tx.amount;
    }
    return { expenses, income, balance: income - expenses };
  }, [monthTransactions]);

  const displayedTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return transactions
        .filter((tx) => {
          const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name || '' : '';
          return (
            tx.title.toLowerCase().includes(q) ||
            tx.description.toLowerCase().includes(q) ||
            catName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => b.date.localeCompare(a.date));
    }
    if (selectedDay) {
      return monthTransactions.filter((t) => t.date === selectedDay);
    }
    return monthTransactions;
  }, [transactions, monthTransactions, searchQuery, selectedDay, catMap]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, { items: Transaction[]; dayExpense: number; dayIncome: number }>();
    for (const tx of displayedTransactions) {
      const g = groups.get(tx.date) || { items: [], dayExpense: 0, dayIncome: 0 };
      g.items.push(tx);
      if (tx.type === 'expense') g.dayExpense += tx.amount;
      if (tx.type === 'income') g.dayIncome += tx.amount;
      groups.set(tx.date, g);
    }
    return Array.from(groups.entries());
  }, [displayedTransactions]);

  // Calendar grid data for current selected month
  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const dailyMap = new Map<string, { exp: number; inc: number }>();
    for (const tx of monthTransactions) {
      const cur = dailyMap.get(tx.date) || { exp: 0, inc: 0 };
      if (tx.type === 'expense') cur.exp += tx.amount;
      if (tx.type === 'income') cur.inc += tx.amount;
      dailyMap.set(tx.date, cur);
    }
    const avgDailyBudget = overallBudget > 0 ? overallBudget / daysInMonth : 0;
    const cells: Array<{ day: number | null; dateStr?: string; exp: number; inc: number; over: boolean }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, exp: 0, inc: 0, over: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const stats = dailyMap.get(dateStr) || { exp: 0, inc: 0 };
      cells.push({
        day: d,
        dateStr,
        exp: stats.exp,
        inc: stats.inc,
        over: avgDailyBudget > 0 && stats.exp > avgDailyBudget,
      });
    }
    return { cells, avgDailyBudget };
  }, [year, month, monthPrefix, monthTransactions, overallBudget]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(year, month + delta, 1);
    setYear(dt.getFullYear());
    setMonth(dt.getMonth());
    setSelectedDay(null);
  };

  const toggleHideBalances = async () => {
    const current = await db.settings.toCollection().first();
    if (current?.id != null) {
      await db.settings.update(current.id, { hideBalances: !hideBalances });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 rounded-2xl p-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-sm font-semibold text-slate-900 dark:text-white min-w-[92px] text-center">
            {MONTH_NAMES[month]} {year}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleHideBalances}
            className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            title={hideBalances ? 'Show balances' : 'Hide balances'}
          >
            {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setCalendarOpen((v) => !v)}
            className={`p-2.5 rounded-2xl transition ${
              calendarOpen
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
            title="Calendar view"
          >
            <CalendarIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setSearchQuery('');
            }}
            className={`p-2.5 rounded-2xl transition ${
              searchOpen
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
            title="Search all history"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {searchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any title, note, or category across all years..."
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Monthly Summary Card */}
      <div className="grid grid-cols-3 gap-2.5 bg-slate-900 dark:bg-slate-900 text-white rounded-3xl p-4 shadow-sm border border-slate-800">
        <div>
          <div className="text-[11px] text-slate-400 font-medium">Expenses</div>
          <div className="text-base sm:text-lg font-bold text-rose-400 mt-0.5 truncate">
            {formatMoney(summary.expenses, currency, hideBalances)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400 font-medium">Income</div>
          <div className="text-base sm:text-lg font-bold text-emerald-400 mt-0.5 truncate">
            {formatMoney(summary.income, currency, hideBalances)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400 font-medium">Balance</div>
          <div className="text-base sm:text-lg font-bold text-white mt-0.5 truncate">
            {formatMoney(summary.balance, currency, hideBalances)}
          </div>
        </div>
      </div>

      {/* Optional Calendar Grid */}
      {calendarOpen && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Tap a date to filter · Double-tap to add
            </span>
            {selectedDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="text-xs font-semibold text-emerald-600"
              >
                Show full month
              </button>
            )}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.cells.map((cell, idx) =>
              cell.day === null ? (
                <div key={`empty-${idx}`} className="h-12" />
              ) : (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() =>
                    setSelectedDay((prev) =>
                      prev === cell.dateStr ? null : cell.dateStr!
                    )
                  }
                  onDoubleClick={() => onAddForDate(cell.dateStr!)}
                  className={`h-12 rounded-xl p-1 flex flex-col items-center justify-between text-xs border transition ${
                    selectedDay === cell.dateStr
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                      : cell.over
                      ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20'
                      : cell.exp > 0
                      ? 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                      : 'border-transparent'
                  }`}
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {cell.day}
                  </span>
                  {cell.exp > 0 && (
                    <span className="text-[9px] font-medium text-rose-500 truncate max-w-full">
                      -{formatCompactNumber(cell.exp, hideBalances)}
                    </span>
                  )}
                </button>
              )
            )}
          </div>
          {calendarDays.avgDailyBudget > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span>
                Daily budget target:{' '}
                {formatMoney(Math.round(calendarDays.avgDailyBudget), currency, hideBalances)}
              </span>
              <span className="text-rose-500">Red = Over daily budget</span>
            </div>
          )}
        </div>
      )}

      {/* Daily Transactions List */}
      {groupedByDate.length === 0 ? (
        <div className="text-center py-14 px-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {searchQuery
              ? 'No matching transactions found.'
              : `No records for ${MONTH_NAMES[month]} ${year}.`}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Tap the + button below to add an expense or income.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map(([dateStr, group]) => (
            <div
              key={dateStr}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50/80 dark:bg-slate-900/80 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500">
                <span>{formatDayHeading(dateStr)}</span>
                <div className="flex gap-3">
                  {group.dayIncome > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +{formatCompactNumber(group.dayIncome, hideBalances)}
                    </span>
                  )}
                  {group.dayExpense > 0 && (
                    <span className="text-rose-500">
                      -{formatCompactNumber(group.dayExpense, hideBalances)}
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.items.map((tx) => {
                  const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                  const acc = accMap.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTx(tx)}
                      className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                    >
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 mt-0.5"
                        style={{
                          backgroundColor:
                            tx.type === 'transfer'
                              ? '#3b82f6'
                              : cat?.color || '#64748b',
                        }}
                      >
                        {tx.type === 'transfer' ? (
                          <ArrowLeftRight className="w-4 h-4" />
                        ) : (
                          <DynamicIcon name={cat?.icon || 'Tag'} className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                            {tx.title}
                          </span>
                          {tx.receiptImage && (
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                        </div>
                        {tx.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {tx.description}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                          <span>
                            {tx.type === 'transfer'
                              ? `${acc?.name || 'Account'} → ${toAcc?.name || 'Account'}`
                              : `${cat?.name || 'Other'} · ${acc?.name || 'Cash'}`}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`text-sm font-bold shrink-0 ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tx.type === 'transfer'
                            ? 'text-blue-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatCompactNumber(tx.amount, hideBalances)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
