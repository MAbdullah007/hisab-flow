'use client';

// HISTORY: month header + summary on top; search ("petrol >2000") and filter chips in a bar at the BOTTOM
// (thumb reach, like the new iPhone Safari), month list with sticky day headers + subtotals,
// calendar heatmap toggle, long-press multi-select with bulk actions. Renders in chunks (5,000+ rows).

import { DateField } from '@/components/ui/DateField';
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ledger, labels, naturalQuery, type Order } from './ledger';
import { ArrowLeft, CalendarDays, ChevronDown, List, Search, X } from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import { Sheet } from '@/components/ui/Sheet';
import { Amount, compareTxDesc, dateLabel, groupByDay, monthLabel, shiftMonth, useMoney } from '@/components/home/helpers';
import { MonthSwitcher } from '@/components/home/MonthSwitcher';
import type { AppData } from '@/lib/app-data';
import { addDays, localDate, localMonth } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import type { Account, Category, Transaction, TransactionType } from '@/lib/types';
import { BulkBar, useSelection } from './BulkBar';
import { CalendarHeatmap } from './CalendarHeatmap';
import { DayList } from './DayList';
import { AccountPickerSheet, CategoryPickerSheet } from './Pickers';
import { isEmptyQuery, matchesQuery, parseQuery } from './search';
import { categoryLabel, rootIdOf } from '@/lib/categories';

type Scope = { kind: 'month' } | { kind: 'all' } | { kind: 'range'; from: string; to: string };
const FIRST_CHUNK = 80;
const CHUNK = 150;

function RangeSheet({
  onClose,
  onPick,
  initial,
}: {
  onClose: () => void;
  onPick: (s: Scope) => void;
  initial: Scope;
}) {
  const t = useT();
  const today = localDate();
  const [from, setFrom] = useState(initial.kind === 'range' ? initial.from : addDays(today, -6));
  const [to, setTo] = useState(initial.kind === 'range' ? initial.to : today);
  const presets: { label: string; scope: Scope }[] = [
    { label: t('home.scopeMonth'), scope: { kind: 'month' } },
    { label: t('home.last7'), scope: { kind: 'range', from: addDays(today, -6), to: today } },
    { label: t('home.last30'), scope: { kind: 'range', from: addDays(today, -29), to: today } },
    { label: t('home.scopeAll'), scope: { kind: 'all' } },
  ];
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to);
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('home.dateRange')}
      footer={
        <button
          type="button"
          disabled={!valid}
          onClick={() => onPick({ kind: 'range', from: from <= to ? from : to, to: from <= to ? to : from })}
          className="w-full h-12 rounded-2xl bg-emerald-600 disabled:opacity-50 text-white font-semibold active:scale-[0.98] transition"
        >
          {t('home.applyRange')}
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-2 mb-4">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onPick(p.scope)}
            className="h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold active:scale-95 transition"
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
          {t('home.from')}
          <DateField
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 px-3 text-[15px] text-slate-900 dark:text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
          {t('home.to')}
          <DateField
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 px-3 text-[15px] text-slate-900 dark:text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          />
        </label>
      </div>
    </Sheet>
  );
}

function Chip({
  active,
  onClick,
  children,
  onClear,
  clearLabel,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  onClear?: () => void;
  clearLabel?: string;
}) {
  return (
    <span
      className={`shrink-0 h-9 rounded-full inline-flex items-center text-[13px] font-semibold border transition
        ${active ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
    >
      <button type="button" onClick={onClick} className="h-full ps-3.5 pe-3 inline-flex items-center gap-1 rounded-full">
        {children}
      </button>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={clearLabel}
          className="h-full -ms-1.5 pe-2.5 ps-1 inline-flex items-center rounded-full opacity-80"
        >
          <X className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      )}
    </span>
  );
}

export function HistoryView({ data }: { data: AppData }) {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const m = useMoney(data.settings);
  const selection = useSelection();

  const copy = labels[lang];
  const [book, setBook] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const [note, setNote] = useState(false);
  const [order, setOrder] = useState<Order>('desc');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [type, setType] = useState<TransactionType | 'all'>('all');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [scope, setScope] = useState<Scope>({ kind: 'month' });
  const [month, setMonth] = useState(localMonth);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [day, setDay] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | 'category' | 'account' | 'range'>(null);
  const [limit, setLimit] = useState(FIRST_CHUNK);

  const searchRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(112);
  const [typing, setTyping] = useState(false);
  const [kbInset, setKbInset] = useState(0);

  // Intents from other screens (Home search icon, calendar day links).
  const intent = shell.historyIntent;
  const [seenNonce, setSeenNonce] = useState<number | undefined>(undefined);
  if (intent && intent.nonce !== seenNonce) {
    setSeenNonce(intent.nonce);
    if (intent.day) {
      setQuery('');
      setType('all');
      setCategoryId(null);
      setAccountId(null);
      setReceipt(false);
      setNote(false);
      setBook(false);
      setDay(intent.day);
      setMonth(intent.day.slice(0, 7));
      setScope({ kind: 'month' });
      setView('list');
    }
  }
  useEffect(() => {
    if (intent?.focusSearch) {
      const id = window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(id);
    }
  }, [intent]);

  // Measure the bottom bar so the end of the list can scroll above it.
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // While typing: the bar sits right on top of the on-screen keyboard (like components/ui/Sheet.tsx)
  // and the bottom nav steps aside.
  useEffect(() => {
    if (!typing) return;
    const root = document.documentElement;
    root.dataset.typing = '1';
    const vv = window.visualViewport;
    const update = () => {
      if (!vv) return;
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKbInset(inset > 40 ? inset : 0);
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    return () => {
      delete root.dataset.typing;
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      setKbInset(0);
    };
  }, [typing]);

  // Reset paging when the filter changes ("adjust state while rendering" pattern, no effect).
  const filterKey = `${order}|${book}|${note}|${receipt}|${deferredQuery}|${type}|${categoryId}|${accountId}|${JSON.stringify(scope)}|${month}|${day}|${view}`;
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    setLastKey(filterKey);
    setLimit(FIRST_CHUNK);
  }

  const catMap = useMemo(() => {
    const map = new Map<number, Category>();
    for (const c of data.categories) if (c.id != null) map.set(c.id, c);
    return map;
  }, [data.categories]);
  const accMap = useMemo(() => {
    const map = new Map<number, Account>();
    for (const a of data.accounts) if (a.id != null) map.set(a.id, a);
    return map;
  }, [data.accounts]);

  const sorted = useMemo(() => [...data.transactions].sort((a,b) => compareTxDesc(a,b) || (b.id ?? 0) - (a.id ?? 0)), [data.transactions]);
  const smart = useMemo(() => naturalQuery(deferredQuery), [deferredQuery]);
  const parsed = useMemo(() => parseQuery(smart.text), [smart]);
  const searching = !!smart.date || !isEmptyQuery(parsed);
  // A search looks through every month unless the user picked a date range.
  const effScope: Scope = useMemo(() => (searching && scope.kind === 'month' ? { kind: 'all' } : scope), [searching, scope]);

  // Filtered without the day/scope limits (calendar needs the whole month).
  const base = useMemo(() => {
    const out: Transaction[] = [];
    for (const tx of sorted) {
      if (receipt && !tx.hasReceipt && !tx.receiptImage) continue;
      if (note && !tx.description?.trim()) continue;
      if (smart.date && !tx.date.startsWith(smart.date)) continue;
      if (type !== 'all' && tx.type !== type) continue;
      // a parent filter also includes its sub-categories
      if (categoryId != null && tx.categoryId !== categoryId && rootIdOf(tx.categoryId, data.categories) !== categoryId) continue;
      if (accountId != null && tx.accountId !== accountId && tx.toAccountId !== accountId) continue;
      if (
        searching &&
        !matchesQuery(tx, parsed, () =>
          [
            tx.title,
            tx.description,
            tx.categoryId != null ? `${catMap.get(tx.categoryId)?.name ?? ''} ${categoryLabel(catMap.get(tx.categoryId), data.categories)}` : '',
            accMap.get(tx.accountId)?.name,
          ]
            .join(' ')
            .toLowerCase()
        )
      )
        continue;
      out.push(tx);
    }
    return out;
  }, [sorted, note, receipt, smart.date, type, categoryId, accountId, searching, parsed, catMap, accMap, data.categories]);

  const filtered = useMemo(() => {
    if (day) return base.filter((tx) => tx.date === day);
    if (effScope.kind === 'month') return base.filter((tx) => tx.date.startsWith(month));
    if (effScope.kind === 'range') return base.filter((tx) => tx.date >= effScope.from && tx.date <= effScope.to);
    return base;
  }, [base, day, effScope, month]);

  const balances = useMemo(() => book ? ledger(sorted, data.accounts, accountId) : null, [book, sorted, data.accounts, accountId]);
  const ordered = useMemo(() => {
    if (!book || order === 'desc') return filtered;
    if (order === 'asc') return [...filtered].reverse();
    return [...filtered].sort((a,b) => (a.amount - b.amount) * (order === 'low' ? 1 : -1));
  }, [book, filtered, order]);

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const tx of filtered) {
      if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'income') income += tx.amount;
    }
    return { expense, income };
  }, [filtered]);

  const allGroups = useMemo(() => groupByDay(filtered), [filtered]);
  const groups = useMemo(() => {
    const out = [];
    let rows = 0;
    for (const g of allGroups) {
      if (rows >= limit) break;
      out.push(g);
      rows += g.items.length;
    }
    return out;
  }, [allGroups, limit]);
  const hasMore = groups.length < allGroups.length;

  // Load the next chunk when the sentinel scrolls into view.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((l) => l + CHUNK);
      },
      { rootMargin: '800px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, groups.length]);

  const selected = useMemo(
    () => (selection.selecting ? filtered.filter((tx) => tx.id != null && selection.ids.has(tx.id)) : []),
    [filtered, selection.ids, selection.selecting]
  );

  const scopeLabel =
    day != null
      ? dateLabel(day, lang, true)
      : effScope.kind === 'all'
        ? t('home.scopeAll')
        : effScope.kind === 'range'
          ? `${dateLabel(effScope.from, lang)} – ${dateLabel(effScope.to, lang)}`
          : monthLabel(month, lang);

  const anyFilter = receipt || note || type !== 'all' || categoryId != null || accountId != null || searching || day != null || scope.kind !== 'month';
  const clearAll = () => {
    setReceipt(false);
    setNote(false);
    setQuery('');
    setType('all');
    setCategoryId(null);
    setAccountId(null);
    setScope({ kind: 'month' });
    setDay(null);
  };

  const typeChips: { id: TransactionType | 'all'; label: string }[] = [
    { id: 'all', label: t('home.all') },
    { id: 'expense', label: t('common.expense') },
    { id: 'income', label: t('common.income') },
    { id: 'transfer', label: t('common.transfer') },
  ];

  const catTypes: ('expense' | 'income')[] = type === 'income' ? ['income'] : type === 'expense' ? ['expense'] : ['expense', 'income'];
  const stickyTop = 'var(--hf-top, 0px)';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <button className="inline-flex min-h-11 items-center gap-1 me-auto" onClick={() => shell.goTab('home')}>
          <ArrowLeft size={18} className="rtl:rotate-180" />{t('common.navHome')}
        </button>
        {!selection.selecting && <>
          {book && <select className="order-last rounded-xl min-h-11 bg-slate-100 px-2 dark:bg-slate-800" aria-label={copy.book}
            value={order} onChange={e => setOrder(e.target.value as Order)}>
            {(['desc','asc','high','low'] as const).map(o => <option key={o} value={o}>{copy[o]}</option>)}
          </select>}
          <Chip active={!book && view === 'list'} onClick={() => { setBook(false); setView('list'); }}><List size={16} />{t('home.listView')}</Chip>
          <Chip active={book} onClick={() => { setBook(!book); setView('list'); }}>{copy.book}</Chip>
        </>}
      </div>
      {/* scope line: month switcher (month scope) or label + totals */}
      <div className="flex items-center justify-between gap-2 -mt-1">
        {effScope.kind === 'month' && !day ? (
          <div className="-ms-2">
            <MonthSwitcher value={month} onChange={setMonth} compact />
          </div>
        ) : (
          <div className="flex items-center gap-1 min-w-0">
            <span className="truncate text-[15px] font-semibold">{scopeLabel}</span>
            {day && (
              <button
                type="button"
                onClick={() => setDay(null)}
                aria-label={t('home.clearFilter')}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
          </div>
        )}
        {anyFilter && (
          <button type="button" onClick={clearAll} className="shrink-0 h-9 px-2 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
            {t('home.clearAll')}
          </button>
        )}
      </div>
      {searching && scope.kind === 'month' && (
        <p className="-mt-2 text-[13px] text-slate-500 dark:text-slate-400">{t('home.searchingAll')}</p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600 dark:text-slate-400">
        <span>{t('home.nEntries', { n: filtered.length })}</span>
        {totals.expense > 0 && (
          <span>
            {t('common.expense')} <Amount className="font-semibold text-slate-900 dark:text-slate-100">{m.money(totals.expense)}</Amount>
          </span>
        )}
        {totals.income > 0 && (
          <span>
            {t('common.income')} <Amount className="font-semibold text-emerald-600 dark:text-emerald-400">{m.money(totals.income)}</Amount>
          </span>
        )}
      </div>

      {view === 'calendar' && (
        <CalendarHeatmap
          data={data}
          month={effScope.kind === 'month' ? month : (day ?? localDate()).slice(0, 7)}
          txs={base}
          selectedDay={day}
          onPickDay={(d) => {
            setDay(d);
            setMonth(d.slice(0, 7));
          }}
        />
      )}
      {view === 'calendar' && effScope.kind !== 'month' && (
        <div className="flex justify-center -mt-1">
          <MonthSwitcher value={month} onChange={(ym) => { setScope({ kind: 'month' }); setMonth(ym); setDay(null); }} compact />
        </div>
      )}

      {book && balances && filtered.length > 0 && (
        <div className="text-xs">
          <p className="mb-2 text-slate-500 dark:text-slate-400">{copy.hint}</p>
          <div className="grid grid-cols-3 gap-1 text-center font-semibold">
            <span>{copy.in}</span><span>{copy.out}</span><span>{t('common.balance')}</span>
          </div>
          {ordered.slice(0, limit).map(tx => {
            const row = balances.get(tx);
            if (!row) return null;
            return <button key={tx.id} className="w-full py-3 border-b border-slate-200 dark:border-slate-800"
              onClick={() => shell.openAdd({ editingTx:tx })}>
              <span className="flex justify-between items-baseline gap-2 mb-1">
                <strong className="truncate text-sm">{tx.title}</strong>
                <span className="shrink-0">{dateLabel(tx.date,lang,true)}</span>
              </span>
              {tx.type === 'transfer' && <span className="block text-start">{t('common.transfer')} · {m.money(tx.amount)}</span>}
              <span className="grid grid-cols-3 gap-1 break-all font-semibold tabular-nums">
                <span dir="ltr" className="text-emerald-700 dark:text-emerald-400">{row.delta > 0 ? m.money(row.delta) : '—'}</span>
                <span dir="ltr" className="text-rose-600 dark:text-rose-400">{row.delta < 0 ? m.money(-row.delta) : '—'}</span>
                <span dir="ltr">{m.money(row.balance)}</span>
              </span>
            </button>;
          })}
          {ordered.length > limit && <button className="min-h-11 w-full" onClick={() => setLimit(l => l + CHUNK)}>{t('home.loadMore')}</button>}
        </div>
      )}
      {(!book || !filtered.length) && (view === 'list' || day) &&
        (groups.length ? (
          <div className="relative">
            <DayList
              groups={groups}
              data={data}
              selection={selection}
              stickyTop={stickyTop}
              tipId="multi-select"
              tipText={t('home.tipMultiSelect')}
            />
            {hasMore && (
              <div ref={sentinelRef} className="py-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setLimit((l) => l + CHUNK)}
                  className="h-11 px-4 rounded-2xl text-[14px] font-semibold text-emerald-700 dark:text-emerald-400"
                >
                  {t('home.loadMore')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-[22px] border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">
            <p className="text-[15px] font-semibold">{searching || anyFilter ? t('home.noMatch') : t('home.nothingThatMonth')}</p>
            <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
              {searching ? t('home.noMatchHint') : t('home.emptyHistoryHint')}
            </p>
            {effScope.kind === 'month' && !searching && !day && (
              <button
                type="button"
                onClick={() => setMonth((mm) => shiftMonth(mm, -1))}
                className="mt-3 h-10 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-[13px] font-semibold"
              >
                {t('home.prevMonth')}
              </button>
            )}
          </div>
        ))}

      {sheet === 'category' && (
        <CategoryPickerSheet
          open
          onClose={() => setSheet(null)}
          categories={data.categories}
          types={catTypes}
          selectedId={categoryId}
          title={t('home.filterCategory')}
          allowAny
          onPick={(c) => {
            setCategoryId(c?.id ?? null);
            if (c && type !== 'all' && type !== c.type) setType(c.type);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'account' && (
        <AccountPickerSheet
          open
          onClose={() => setSheet(null)}
          accounts={data.accounts}
          selectedId={accountId}
          title={t('home.filterAccount')}
          allowAny
          onPick={(a) => {
            setAccountId(a?.id ?? null);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'range' && (
        <RangeSheet
          initial={scope}
          onClose={() => setSheet(null)}
          onPick={(s) => {
            setScope(s);
            setDay(null);
            setSheet(null);
          }}
        />
      )}

      {selection.selecting && (
        <BulkBar
          data={data}
          selected={selected}
          onClear={selection.clear}
          allSelected={selected.length === filtered.length && filtered.length > 0}
          onSelectAll={() => selection.setMany(filtered, selected.length !== filtered.length)}
          selectAllLabel={anyFilter ? t('home.selectAllFilter', { n: filtered.length }) : t('home.selectAllN', { n: filtered.length })}
        />
      )}
      {/* room for the bottom search bar */}
      <div aria-hidden="true" style={{ height: barH }} />

      {/* Search + filters at the bottom, right above the nav (easy thumb reach), above the keyboard while typing */}
      <div
        ref={barRef}
        role="search"
        onMouseDown={(e) => {
          // tapping a chip while typing keeps the keyboard (and the bar) where it is
          if (typing && e.target !== searchRef.current) e.preventDefault();
        }}
        className="fixed inset-x-0 z-20 in-data-[selecting=1]:invisible bottom-[var(--hf-bar-b)] md:bottom-0
          bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur border-t border-slate-200/80 dark:border-slate-800/80"
        style={
          {
            '--hf-bar-b': typing ? `${kbInset}px` : 'calc(4rem + env(safe-area-inset-bottom))',
          } as React.CSSProperties
        }
      >
        <div className="max-w-3xl mx-auto px-4 pt-2 pb-2 md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div
          className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 ps-4 pe-10 overscroll-x-contain
            [mask-image:linear-gradient(to_right,#000_calc(100%-36px),transparent)]
            rtl:[mask-image:linear-gradient(to_left,#000_calc(100%-36px),transparent)]"
        >
          {typeChips.map((c) => (
            <Chip key={c.id} active={type === c.id} onClick={() => setType(c.id)}>
              {c.label}
            </Chip>
          ))}
          <Chip
            active={categoryId != null}
            onClick={() => setSheet('category')}
            onClear={categoryId != null ? () => setCategoryId(null) : undefined}
            clearLabel={t('home.clearFilter')}
          >
            {categoryId != null ? categoryLabel(catMap.get(categoryId), data.categories) || t('home.category') : t('home.category')}
            {categoryId == null && <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />}
          </Chip>
          <Chip
            active={accountId != null}
            onClick={() => setSheet('account')}
            onClear={accountId != null ? () => setAccountId(null) : undefined}
            clearLabel={t('home.clearFilter')}
          >
            {accountId != null ? accMap.get(accountId)?.name ?? t('home.account') : t('home.account')}
            {accountId == null && <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />}
          </Chip>
          <Chip
            active={scope.kind !== 'month'}
            onClick={() => setSheet('range')}
            onClear={scope.kind !== 'month' ? () => setScope({ kind: 'month' }) : undefined}
            clearLabel={t('home.clearFilter')}
          >
            {scope.kind === 'month' ? t('home.dateRange') : scope.kind === 'all' ? t('home.scopeAll') : t('home.customRange')}
            {scope.kind === 'month' && <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />}
          </Chip>
          <Chip active={receipt} onClick={() => setReceipt(!receipt)}>{copy.receipt}</Chip>
          <Chip active={note} onClick={() => setNote(!note)}>{copy.note}</Chip>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label className="relative flex-1">
            <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" strokeWidth={1.75} />
            <input
              ref={searchRef}
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              placeholder={copy.example}
              aria-label={t('common.search')}
              className="w-full h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ps-11 pe-10 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label={t('home.clearSearch')}
                className="absolute end-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl flex items-center justify-center text-slate-400"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => {
              setBook(false);
              setView((v) => (v === 'list' ? 'calendar' : 'list'));
              setDay(null);
            }}
            aria-label={view === 'list' ? t('home.calendarView') : t('home.listView')}
            aria-pressed={view === 'calendar'}
            className={`relative shrink-0 w-12 h-12 rounded-2xl border flex items-center justify-center transition
              ${view === 'calendar' ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}
          >
            {view === 'list' ? <CalendarDays className="w-5 h-5" strokeWidth={1.75} /> : <List className="w-5 h-5" strokeWidth={1.75} />}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
