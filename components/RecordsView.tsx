'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Mic,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  computeAccountBalances,
  db,
  formatCompactNumber,
  formatMoney,
} from '@/lib/db';
import { DynamicIcon } from '@/lib/icons';
import { tryWrite } from '@/lib/ui/toast';
import { computeAIInsights, executeHomeVoiceCommand } from '@/lib/smart-suggest';
import type { Account, Budget, Category, DebtRecord, Transaction } from '@/lib/types';

interface Props {
  transactions: Transaction[];
  isLoading?: boolean;
  /** Instant-open snapshot values, used until live data is loaded (see lib/ui/snapshot.ts). */
  preview?: {
    summary: { expenses: number; income: number; balance: number };
    balances: Record<number, number>;
  } | null;
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  debts: DebtRecord[];
  currency: string;
  hideBalances: boolean;
  onEditTx: (tx: Transaction) => void;
  onAddForDate: (date: string) => void;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const ALL_YEARS = Array.from({ length: 36 }, (_, i) => 2000 + i);

function formatDayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
  return `${MONTH_NAMES[m - 1]} ${d} · ${weekday}`;
}

export function RecordsView({
  transactions,
  isLoading = false,
  preview = null,
  categories,
  accounts,
  budgets,
  debts,
  currency,
  hideBalances,
  onEditTx,
  onAddForDate,
}: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(now.getFullYear());
  const [yearOffset, setYearOffset] = useState(19); // starts around 2019-2030

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<number | null>(null);

  // Account Quick Sheet
  const [inspectAccount, setInspectAccount] = useState<Account | null>(null);
  const [openingInput, setOpeningInput] = useState('');

  // WhatsApp-style Voice Recording State
  const [askingVoice, setAskingVoice] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [aiAnswer, setAiAnswer] = useState('');
  const [cmdInputOpen, setCmdInputOpen] = useState(false);
  const [cmdText, setCmdText] = useState('');
  const [insightsOpen, setInsightsOpen] = useState(false);

  useEffect(() => {
    if (!askingVoice) {
      setRecSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [askingVoice]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const accMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const accountBalances = useMemo(
    () =>
      preview
        ? new Map(Object.entries(preview.balances).map(([k, v]) => [Number(k), v]))
        : computeAccountBalances(accounts, transactions),
    [accounts, transactions, preview]
  );

  const overallBudget = useMemo(
    () => budgets.find((b) => b.categoryId === null)?.amount ?? 0,
    [budgets]
  );

  const aiInsights = useMemo(
    () => computeAIInsights(transactions, categories, budgets, currency),
    [transactions, categories, budgets, currency]
  );

  const udhaarSummary = useMemo(() => {
    let toReceive = 0;
    let toPay = 0;
    for (const d of debts) {
      if (d.settled) continue;
      if (d.type === 'lent') toReceive += d.amount;
      else toPay += d.amount;
    }
    return { toReceive, toPay };
  }, [debts]);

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
    const nowMonth = new Date();
    if (
      preview &&
      year === nowMonth.getFullYear() &&
      month === nowMonth.getMonth()
    ) {
      return preview.summary;
    }
    let expenses = 0;
    let income = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') expenses += tx.amount;
      else if (tx.type === 'income') income += tx.amount;
    }
    return { expenses, income, balance: income - expenses };
  }, [monthTransactions, preview, year, month]);

  const displayedTransactions = useMemo(() => {
    let list = monthTransactions;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = transactions
        .filter((tx) => {
          const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name || '' : '';
          return (
            tx.title.toLowerCase().includes(q) ||
            tx.description.toLowerCase().includes(q) ||
            catName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => b.date.localeCompare(a.date));
    } else if (selectedDay) {
      list = monthTransactions.filter((t) => t.date === selectedDay);
    }
    if (filterAccountId != null) {
      list = list.filter(
        (t) => t.accountId === filterAccountId || t.toAccountId === filterAccountId
      );
    }
    return list;
  }, [transactions, monthTransactions, searchQuery, selectedDay, filterAccountId, catMap]);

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

  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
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
    await tryWrite(async () => {
      const current = await db.settings.toCollection().first();
      if (current?.id != null) {
        await db.settings.update(current.id, { hideBalances: !hideBalances });
      }
    });
  };

  const handleVoiceCommand = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        start: () => void;
        stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        start: () => void;
        stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiAnswer('Voice command Chrome/Android browser mein chalta hai.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    setAskingVoice(true);
    setAiAnswer('');
    let handledFinal = false;

    rec.onresult = async (e) => {
      const res = e.results[e.results.length - 1];
      const transcript = res?.[0]?.transcript || '';
      if (!transcript) return;
      const isFinalFlag = (res as unknown as { isFinal?: boolean }).isFinal;
      if (isFinalFlag === false) {
        setAiAnswer(`Listening: "${transcript}"...`);
        return;
      }
      handledFinal = true;
      const reply = await executeHomeVoiceCommand(
        transcript,
        transactions,
        categories,
        accounts,
        budgets,
        currency
      );
      setAiAnswer(`"${transcript}" → ${reply}`);
      setAskingVoice(false);
    };
    (rec as unknown as { onerror: (err?: { error?: string }) => void }).onerror = (err) => {
      const code = err?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setAiAnswer('Mic permission denied. Browser settings mein Microphone Allow karein.');
      } else if (code === 'no-speech') {
        setAiAnswer('Koi awaaz nahi sunai di — mic ke qareeb bol kar dobara try karein.');
      } else if (code === 'network') {
        setAiAnswer(
          'Brave browser built-in Mic speech ko block karta hai. Chrome use karein, ya neeche apni command type / Gboard mic se dictate karein!'
        );
        setCmdInputOpen(true);
      } else {
        setAiAnswer('Voice error — Chrome browser use karein.');
      }
      setAskingVoice(false);
    };
    rec.onend = () => {
      if (!handledFinal) setAskingVoice(false);
    };
    try {
      rec.start();
    } catch {
      setAiAnswer('Mic start nahi ho saka. Page refresh karke try karein.');
      setAskingVoice(false);
    }
  };

  const saveOpeningBalance = async () => {
    if (!inspectAccount?.id) return;
    const val = parseFloat(openingInput) || 0;
    const accId = inspectAccount.id;
    if (!(await tryWrite(() => db.accounts.update(accId, { openingBalance: val })))) return;
    setInspectAccount(null);
  };

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-3.5">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPickerYear(year);
              setPickerOpen(true);
            }}
            className="px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>
              {MONTH_NAMES[month]} {year}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleVoiceCommand}
            className={`px-2.5 py-2 rounded-2xl inline-flex items-center gap-1 text-xs font-semibold transition ${
              askingVoice
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
            }`}
            title="Voice Add, Delete, Move, or Ask AI"
          >
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline">Voice AI</span>
          </button>
          <button
            type="button"
            onClick={toggleHideBalances}
            className="p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            title={hideBalances ? 'Show balances' : 'Hide balances'}
          >
            {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setCalendarOpen((v) => !v)}
            className={`p-2 rounded-2xl border transition ${
              calendarOpen
                ? 'bg-emerald-500 border-emerald-500 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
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
            className={`p-2 rounded-2xl border transition ${
              searchOpen
                ? 'bg-emerald-500 border-emerald-500 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Search all history"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* WhatsApp-Style Live Recording Bar */}
      {askingVoice && (
        <div className="flex items-center justify-between bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
            <span className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {formatTimer(recSeconds)}
            </span>
            <span className="text-xs text-rose-700 dark:text-rose-200 truncate">
              Bolien: &ldquo;Add 500 on food&rdquo; ya &ldquo;Is saal chaye par kitna kharcha?&rdquo;
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAskingVoice(false)}
            className="px-3 py-1 rounded-xl bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <Square className="w-3 h-3 fill-current" /> Stop
          </button>
        </div>
      )}

      {/* AI Voice Answer Card + Smart Command Input Fallback (Works in Brave too!) */}
      {(aiAnswer || cmdInputOpen) && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl px-4 py-3 space-y-2.5">
          {aiAnswer && (
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-xs font-medium text-emerald-950 dark:text-emerald-100 flex-1 leading-relaxed">
                {aiAnswer}
              </p>
              <button
                type="button"
                onClick={() => {
                  setAiAnswer('');
                  setCmdInputOpen(false);
                }}
                className="text-emerald-600 dark:text-emerald-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {cmdInputOpen && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cmdText.trim()) return;
                const reply = await executeHomeVoiceCommand(
                  cmdText.trim(),
                  transactions,
                  categories,
                  accounts,
                  budgets,
                  currency
                );
                setAiAnswer(`"${cmdText.trim()}" → ${reply}`);
                setCmdText('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={cmdText}
                onChange={(e) => setCmdText(e.target.value)}
                placeholder='Type or use keyboard mic: "Chai 250 food kal"...'
                className="flex-1 min-w-0 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold shrink-0"
              >
                Run
              </button>
            </form>
          )}
        </div>
      )}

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
      <div className="grid grid-cols-3 gap-2.5 bg-slate-900 text-white rounded-3xl p-4 shadow-sm border border-slate-800">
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

      {/* Interactive Account Pills (Tap to inspect / set opening balance / filter) */}
      {accounts.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {accounts.map((acc) => {
            const bal = acc.id != null ? accountBalances.get(acc.id) ?? 0 : 0;
            const isFiltered = filterAccountId === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  setInspectAccount(acc);
                  setOpeningInput(String(acc.openingBalance || 0));
                }}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-2xl border transition ${
                  isFiltered
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                    : 'bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800'
                }`}
              >
                <div
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: acc.color }}
                >
                  <DynamicIcon name={acc.icon} className="w-3.5 h-3.5" />
                </div>
                <div className="text-xs whitespace-nowrap">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    {acc.name}:{' '}
                  </span>
                  <span
                    className={`font-bold ${
                      bal < 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatMoney(bal, currency, hideBalances)}
                  </span>
                </div>
              </button>
            );
          })}
          {filterAccountId != null && (
            <button
              type="button"
              onClick={() => setFilterAccountId(null)}
              className="shrink-0 px-3 py-2 rounded-2xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold"
            >
              Clear Filter ×
            </button>
          )}
        </div>
      )}

      {/* Collapsible AI Insights Accordion (Zero Clutter) */}
      {aiInsights.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setInsightsOpen((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              AI Insights ({aiInsights.length})
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-normal">
              {insightsOpen ? 'Hide' : 'View'}
              {insightsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>
          {insightsOpen && (
            <div className="px-3.5 pb-3 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
              {aiInsights.map((ins) => (
                <div
                  key={ins.id}
                  className={`rounded-xl px-3 py-2 text-xs ${
                    ins.kind === 'spike'
                      ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                      : ins.kind === 'budget'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="font-semibold">{ins.title}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">{ins.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subtle Udhaar Pill (separate from Expense/Income/Balance) */}
      {(udhaarSummary.toReceive > 0 || udhaarSummary.toPay > 0) && (
        <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-[11px] font-medium">
          <span className="text-amber-800 dark:text-amber-200">
            Udhaar (Separate from Balance):
          </span>
          <div className="flex gap-3">
            {udhaarSummary.toReceive > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                Lene: {formatMoney(udhaarSummary.toReceive, currency, hideBalances)}
              </span>
            )}
            {udhaarSummary.toPay > 0 && (
              <span className="text-rose-500 font-bold">
                Dene: {formatMoney(udhaarSummary.toPay, currency, hideBalances)}
              </span>
            )}
          </div>
        </div>
      )}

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
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="text-center py-12 px-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800">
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
                  const iconColor =
                    tx.type === 'transfer' ? '#3b82f6' : cat?.color || '#64748b';

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTx(tx)}
                      className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                    >
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: `${iconColor}18`,
                          color: iconColor,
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
                          {(tx.hasReceipt || tx.receiptImage) && (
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

      {/* Account Quick-Detail / Opening Balance Sheet */}
      {inspectAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                  style={{ backgroundColor: inspectAccount.color }}
                >
                  <DynamicIcon name={inspectAccount.icon} className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold">{inspectAccount.name}</h3>
                  <p className="text-[11px] text-slate-400 uppercase">
                    {inspectAccount.type}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectAccount(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 rounded-2xl p-3.5 border border-slate-200/70 dark:border-slate-800">
              <div className="text-xs text-slate-400">Current Balance</div>
              <div className="text-xl font-bold mt-0.5">
                {formatMoney(
                  inspectAccount.id != null
                    ? accountBalances.get(inspectAccount.id) ?? 0
                    : 0,
                  currency,
                  hideBalances
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Set Opening Balance ({currency})
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={saveOpeningBalance}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (inspectAccount.id != null) {
                  setFilterAccountId(inspectAccount.id);
                }
                setInspectAccount(null);
              }}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              Filter Records by {inspectAccount.name}
            </button>
          </div>
        </div>
      )}

      {/* Direct Year + Month Jump Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Jump to Year & Month
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <button
                type="button"
                onClick={() => setYearOffset((o) => Math.max(0, o - 12))}
                disabled={yearOffset === 0}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
              >
                ← Earlier
              </button>
              <span>
                {ALL_YEARS[yearOffset]} – {ALL_YEARS[Math.min(ALL_YEARS.length - 1, yearOffset + 11)]}
              </span>
              <button
                type="button"
                onClick={() =>
                  setYearOffset((o) => Math.min(ALL_YEARS.length - 12, o + 12))
                }
                disabled={yearOffset >= ALL_YEARS.length - 12}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
              >
                Later →
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {ALL_YEARS.slice(yearOffset, yearOffset + 12).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setPickerYear(y)}
                  className={`py-2 rounded-xl text-xs font-bold transition ${
                    pickerYear === y
                      ? 'bg-slate-900 dark:bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {MONTH_NAMES.map((mName, idx) => {
                const isSelected = pickerYear === year && idx === month;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      setYear(pickerYear);
                      setMonth(idx);
                      setSelectedDay(null);
                      setPickerOpen(false);
                    }}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    {mName}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const n = new Date();
                setYear(n.getFullYear());
                setMonth(n.getMonth());
                setSelectedDay(null);
                setPickerOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Jump to Current Month ({MONTH_NAMES[now.getMonth()]} {now.getFullYear()})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
