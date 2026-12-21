'use client';

// Stats (UI-C). Contract: export function StatsView(p: { data: AppData; onEditTx: (tx: Transaction) => void })

import { DateField } from '@/components/ui/DateField';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, PieChart, X } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { addDays, localDate } from '@/lib/date';
import { displayName } from '@/lib/categories';
import { DynamicIcon } from '@/lib/icons';
import { useLang, useT } from '@/lib/i18n';
import type { Category, Transaction } from '@/lib/types';
import { Card, EmptyState, Money, Segmented, dayLabel, inputCls, money, monthLabel, mutedCls, smallCls } from '@/components/more/ui';
import { tagCopy, byTag, tagKey, type Breakdown } from './tags';
import { ChartCard, CompareBars, DataTable, Donut, TrendBars, pctText } from './charts';
import { useBackHandler } from '@/lib/ui/use-back';
import { useSwipeX } from '@/lib/ui/swipe';
import {
  byCategory,
  compareRows,
  dailyBudget,
  donutSlices,
  inRange,
  previousRange,
  rangeFor,
  sliceKeyOf,
  subKeyOf,
  trendBuckets,
  type Kind,
  type Period,
  type Range,
} from './stats-data';

const PAGE = 60;

export function StatsView({ data, onEditTx }: { data: AppData; onEditTx: (tx: Transaction) => void }) {
  const t = useT();
  const lang = useLang();
  const s = data.settings;
  const [group, setGroup] = useState<Breakdown>('categories');
  const copy = tagCopy[lang];
  const groupLabel = group === 'categories' ? t('more.categories') : copy[group];
  const [kind, setKind] = useState<Kind>('expense');
  const [period, setPeriod] = useState<'week' | 'month' | 'year' | 'custom'>('month');
  const [fy, setFy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [custom, setCustom] = useState(() => ({ from: addDays(localDate(), -29), to: localDate() }));
  const [sel, setSel] = useState<{ scope: string; key: string } | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const eff: Period = period === 'year' && fy ? 'fy' : period;
  const range = useMemo(() => rangeFor(eff, offset, custom), [eff, offset, custom]);
  const elapsed = daysElapsed(range);
  const partial = elapsed < range.days;
  const prevRange = useMemo(() => {
    const prev = previousRange(eff, offset, range, custom);
    return partial && elapsed < prev.days ? {...prev, days:elapsed, to:addDays(prev.from,elapsed-1)} : prev;
  }, [eff, offset, range, custom, elapsed, partial]);
  const scope = `${group}|${kind}|${eff}|${range.from}|${range.to}`;
  const selected = sel && sel.scope === scope ? sel.key : null;
  const [subSel, setSubSel] = useState<string | null>(null); // sub filter inside the selected parent
  const select = (key: string | null) => {
    setSel(key ? { scope, key } : null);
    setSubSel(null);
    setLimit(PAGE);
  };

  const noneLabel = t('more.noCategory');
  const otherLabel = t('more.others');
  const txs = useMemo(() => inRange(data.transactions, kind, partial ? {...range,to:addDays(range.from,elapsed-1)} : range), [data.transactions, kind, range, partial, elapsed]);
  const prevTxs = useMemo(() => inRange(data.transactions, kind, prevRange), [data.transactions, kind, prevRange]);
  const catOpts = useMemo(
    () => ({ label: (c: Category) => displayName(c, lang), selfLabel: (name: string) => t('more.onlyParent', { name }) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t changes with lang
    [lang]
  );
  const catMap = useMemo(() => new Map<number | undefined, Category>(data.categories.map((c) => [c.id, c])), [data.categories]);
  const cats = useMemo(() => group === 'categories' ? byCategory(txs, data.categories, noneLabel, catOpts) : byTag(txs, group, copy.none), [txs, data.categories, noneLabel, catOpts, group, copy.none]);
  const prevCats = useMemo(() => group === 'categories' ? byCategory(prevTxs, data.categories, noneLabel, catOpts) : byTag(prevTxs, group, copy.none), [prevTxs, data.categories, noneLabel, catOpts, group, copy.none]);
  const slices = useMemo(() => donutSlices(cats, otherLabel), [cats, otherLabel]);
  const total = cats.reduce((a, c) => a + c.total, 0);
  const prevTotal = prevCats.reduce((a, c) => a + c.total, 0);
  const trend = useMemo(() => trendBuckets(txs, range, (ym) => monthLabel(ym, lang, true).split(' ')[0]), [txs, range, lang]);
  const budgetLine = kind === 'expense' ? dailyBudget(data.budgets, range, eff) : null;
  const compare = useMemo(() => compareRows(cats, prevCats), [cats, prevCats]);

  const rangeLabel = labelForRange(eff, range, lang, t);
  const swipe = useSwipeX({
    disabled: period === 'custom',
    onPrev: () => setOffset((o) => o - 1),
    onNext: () => setOffset((o) => Math.min(0, o + 1)),
  });
  const prevWord = t(`more.prev_${eff}`) + (partial ? (lang === 'en' ? ' (same period so far)' : lang === 'roman' ? ' (itne hi din)' : ' (اتنے ہی دن)') : '');
  const canNext = eff !== 'custom' && offset < 0;
  const kindWord = kind === 'expense' ? t('common.expense') : t('common.income');

  // selected category entries
  const selSlice = slices.find((x) => x.key === selected) ?? cats.find((x) => x.key === selected);
  const selKeys = selSlice ? new Set(selSlice.members ? selSlice.members.map((m) => m.key) : [selSlice.key]) : null;
  const subSlices = selSlice && !selSlice.members ? selSlice.subs : undefined;
  const subPick = subSlices?.find((x) => x.key === subSel) ?? null;
  const selTxs = selKeys
    ? txs
        .filter((tx) => selKeys.has(group === 'categories' ? sliceKeyOf(tx, catMap) : tagKey(tx, group)) && (!subPick || subKeyOf(tx, catMap) === subPick.key))
        .sort((a, b) => (a.date === b.date ? (b.time || '').localeCompare(a.time || '') : a.date < b.date ? 1 : -1))
    : [];

  const activeBuckets = trend.buckets.filter((b) => b.total > 0);
  const peak = activeBuckets.reduce<(typeof activeBuckets)[number] | null>((m, b) => (!m || b.total > m.total ? b : m), null);
  const bucketLabel = (b: { key: string }) => (trend.unit === 'day' ? dayLabel(b.key, lang) : monthLabel(b.key, lang));
  const delta = total - prevTotal;

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{t('more.statsTitle')}</h1>
      {/* one compact row: Expense/Income · ‹ period ▾ › (Week / Month / Year / FY / Custom in the menu) */}
      <div className="flex items-center gap-2">
        <div className="w-[9.5rem] shrink-0 min-[400px]:w-44">
          <Segmented
            ariaLabel={t('more.type')}
            value={kind}
            onChange={(v) => setKind(v)}
            options={[
              { value: 'expense', label: t('common.expense') },
              { value: 'income', label: t('common.income') },
            ]}
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end">
          {period !== 'custom' && (
            <button
              type="button"
              onClick={() => setOffset((o) => o - 1)}
              aria-label={t('more.prevPeriod')}
              className="grid h-11 w-9 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" strokeWidth={1.75} />
            </button>
          )}
          <PeriodMenu
            label={period === 'custom' ? t('more.pCustom') : rangeLabel}
            value={eff}
            onPick={(p) => {
              setPeriod(p === 'fy' ? 'year' : p);
              setFy(p === 'fy');
              setOffset(0);
            }}
            options={[
              { value: 'week', label: t('more.pWeek') },
              { value: 'month', label: t('more.pMonth') },
              { value: 'year', label: t('more.calYear') },
              { value: 'fy', label: t('more.finYear') },
              { value: 'custom', label: t('more.pCustom') },
            ]}
            ariaLabel={t('more.changePeriod')}
          />
          {period !== 'custom' && (
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setOffset((o) => Math.min(0, o + 1))}
              aria-label={t('more.nextPeriod')}
              className="grid h-11 w-9 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-5 w-5 rtl:-scale-x-100" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {period === 'custom' && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-1 block ${smallCls} ${mutedCls}`}>{t('more.from')}</span>
            <DateField className={inputCls} value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} />
          </label>
          <label className="block">
            <span className={`mb-1 block ${smallCls} ${mutedCls}`}>{t('more.to')}</span>
            <DateField className={inputCls} value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} />
          </label>
        </div>
      )}

      {/* swipe the total / chart left or right = next / previous period */}
      <div {...swipe.handlers} className="space-y-3 [touch-action:pan-y]">
      {/* total */}
      <Card className="p-4">
        <div className={`${smallCls} ${mutedCls}`}>{t('more.totalKind', { kind: kindWord })}</div>
        <Money settings={s} value={total} className={`block text-3xl font-bold ${kind === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`} />
        <div className={`mt-1 ${smallCls} ${mutedCls}`}>
          {entriesText(txs.length, t)} · {t('more.avgPerDay', { amount: money(s, Math.round(total / elapsed)) })} · {lang === 'en' ? 'Average over ' + elapsed + (elapsed === 1 ? ' day' : ' days') : lang === 'roman' ? elapsed + ' din ka average' : elapsed + ' دن کی اوسط'}
        </div>
        {prevTotal > 0 && (
          <div className={`mt-1 ${smallCls} ${kind === 'expense' && delta > 0 ? 'font-medium text-slate-800 dark:text-slate-200' : mutedCls}`}>
            {cap(
              delta === 0
                ? t('more.sameAsPrev', { prev: prevWord })
                : t(delta > 0 ? 'more.moreThanPrev' : 'more.lessThanPrev', { amount: money(s, Math.abs(delta)), pct: Math.round((Math.abs(delta) / prevTotal) * 100), prev: prevWord })
            )}
          </div>
        )}
      </Card>
      </div>

      <Segmented ariaLabel={t('more.statsTitle')} value={group} onChange={v => { setGroup(v); select(null); }}
        options={[
          { value: 'categories', label: t('more.categories') },
          { value: 'people', label: copy.people },
          { value: 'places', label: copy.places },
        ]} />
      {group !== 'categories' && <p className={smallCls + ' ' + mutedCls}>{copy.hint}</p>}
      {txs.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-7 w-7" strokeWidth={1.75} />}
          title={t('more.statsEmptyTitle')}
          body={txs.length === 0 ? t('more.statsEmptyBody') : t('more.statsFewBody', { n: 3 - txs.length })}
        />
      ) : (
        <>
          {/* Donut + ranked list (swipe the donut = next / previous period) */}
          <div {...swipe.handlers} className="[touch-action:pan-y]">
          <ChartCard
            title={t('more.whereMoney', { kind: kindWord })}
            summary={
              group !== 'categories' ? groupLabel : cats[0]
                ? cats.length === 1 ? cats[0].name + ' · 100%' : t('more.donutSummary', { cat: cats[0].name, amount: money(s, cats[0].total), pct: Math.round(cats[0].pct * 100), n: cats.length })
                : ''
            }
            table={
              <DataTable
                head={[groupLabel, t('more.amount'), '%']}
                rows={cats.map((c) => [c.name, money(s, c.total), pctText(c.pct)])}
              />
            }
          >
            <Donut slices={slices} total={total} selected={selected} onSelect={select} settings={s} centerLabel={kindWord} />
          </ChartCard>
          </div>

          {selSlice ? (
            <Card className="p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: selSlice.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-semibold">{selSlice.name}</span>
                <Money settings={s} value={selSlice.total} className="font-semibold" />
                <button type="button" onClick={() => select(null)} aria-label={t('more.clearFilter')} className="-me-2 grid h-11 w-11 place-items-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
              {subSlices && (
                <div className="mb-3" role="group" aria-label={t('more.subBreakdown', { name: selSlice.name })}>
                  <p className={`mb-1.5 ${smallCls} font-medium ${mutedCls}`}>{t('more.subBreakdown', { name: selSlice.name })}</p>
                  <ul className="space-y-1">
                    {subSlices.map((x) => {
                      const on = x.key === subSel;
                      return (
                        <li key={x.key}>
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => {
                              setSubSel(on ? null : x.key);
                              setLimit(PAGE);
                            }}
                            className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start ${on ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-[14px] font-medium">{x.name}</span>
                                <Money settings={s} value={x.total} className="shrink-0 text-[14px] font-semibold" />
                              </span>
                              <span className="mt-1 flex items-center gap-2">
                                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                  <span className="block h-full rounded-full" style={{ width: `${Math.max(2, x.pct * 100)}%`, background: x.color, opacity: on || !subSel ? 1 : 0.45 }} />
                                </span>
                                <span className={`w-10 shrink-0 text-end ${smallCls} ${mutedCls}`} dir="ltr">
                                  {pctText(x.pct)}
                                </span>
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {selTxs.slice(0, limit).map((tx) => {
                  const c = tx.categoryId != null ? catMap.get(tx.categoryId) : undefined;
                  const sub = c?.parentId != null && catMap.has(c.parentId) ? c : undefined;
                  return (
                    <li key={tx.id}>
                      <button type="button" onClick={() => onEditTx(tx)} className="flex min-h-14 w-full items-center gap-3 py-2 text-start">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${c?.color ?? '#94a3b8'}22`, color: c?.color ?? '#64748b' }}>
                          <DynamicIcon name={c?.icon ?? 'Tag'} className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{tx.title || displayName(c, lang)}</span>
                          <span className={`block ${smallCls} ${mutedCls}`}>
                            {dayLabel(tx.date, lang)}
                            {selSlice.members && c ? ` · ${displayName(c.parentId != null ? catMap.get(c.parentId) ?? c : c, lang)}` : ''}
                            {sub && !subPick ? ` · ${displayName(sub, lang)}` : ''}
                          </span>
                        </span>
                        <Money settings={s} value={tx.amount} className={`font-semibold ${kind === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''}`} />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {selTxs.length > limit && (
                <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mt-2 min-h-11 w-full rounded-2xl text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50">
                  {t('more.showMore', { n: selTxs.length - limit })}
                </button>
              )}
            </Card>
          ) : (
            <Card className="p-2">
              <ul>
                {cats.map((c) => (
                  <li key={c.key}>
                    <button type="button" onClick={() => select(c.key)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 py-2 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${c.color}22`, color: c.color }}>
                        <DynamicIcon name={c.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-medium">{c.name}</span>
                          <Money settings={s} value={c.total} className="shrink-0 font-semibold" />
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (c.total / (cats[0]?.total || 1)) * 100)}%`, background: c.color }} />
                          </span>
                          <span className={`shrink-0 text-end ${smallCls} ${mutedCls}`}>
                            <span dir="ltr">{pctText(c.pct)}</span> · {entriesText(c.count, t)}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Trend */}
          {activeBuckets.length >= 3 ? (
            <ChartCard
              title={trend.unit === 'day' ? t('more.dailyTrend') : t('more.monthlyTrend')}
              summary={
                peak
                  ? t(trend.unit === 'day' ? 'more.trendSummaryDay' : 'more.trendSummaryMonth', {
                      when: bucketLabel(peak),
                      amount: money(s, peak.total),
                      avg: money(s, Math.round(total / Math.max(1, activeBuckets.length))),
                    })
                  : ''
              }
              table={<DataTable head={[trend.unit === 'day' ? t('more.date') : t('more.month'), t('more.amount')]} rows={activeBuckets.map((b) => [bucketLabel(b), money(s, b.total)])} />}
            >
              <TrendBars buckets={trend.buckets} kind={kind} budgetLine={budgetLine} settings={s} labelFor={bucketLabel} />
            </ChartCard>
          ) : null}

          {/* Compare */}
          {prevTotal > 0 && compare.length >= 1 && compare.some((r) => r.delta !== 0) && (
            <ChartCard
              title={cap(t('more.compareTitle', { prev: prevWord }))}
              summary={(() => {
                const biggest = compare[0];
                return t(biggest.delta > 0 ? 'more.compareSummaryUp' : 'more.compareSummaryDown', { cat: biggest.name, amount: money(s, Math.abs(biggest.delta)), prev: prevWord });
              })()}
              table={
                <DataTable
                  head={[groupLabel, t('more.nowCol'), t('more.prevCol'), '±']}
                  rows={compare.map((r) => [r.name, money(s, r.now), money(s, r.prev), `${r.delta > 0 ? '+' : ''}${money(s, r.delta)}`])}
                />
              }
            >
              <CompareBars rows={compare} settings={s} kind={kind} />
            </ChartCard>
          )}
        </>
      )}
    </div>
  );
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

const entriesText = (n: number, t: (k: string, v?: Record<string, string | number>) => string) =>
  n === 1 ? t('more.entryOne') : t('more.entriesCount', { n });

/** Period chip: shows the current range ("Dec 2026 ▾"); the menu picks Week / Month / Year / FY / Custom. */
function PeriodMenu({
  label,
  value,
  options,
  onPick,
  ariaLabel,
}: {
  label: string;
  value: Period;
  options: { value: Period; label: string }[];
  onPick: (p: Period) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useBackHandler(open, () => setOpen(false), { escape: true });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
  return (
    <div ref={box} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${ariaLabel}: ${label}`}
        className="flex h-11 min-w-0 max-w-full items-center gap-1 rounded-full px-2 text-[14px] font-semibold text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={ariaLabel}
          className="absolute end-0 top-full z-40 mt-1 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        >
          {options.map((o) => {
            const on = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => {
                  onPick(o.value);
                  setOpen(false);
                }}
                className={`flex h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-start text-[15px] ${
                  on ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {o.label}
                {on && <Check className="h-4 w-4 shrink-0" strokeWidth={2} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function daysElapsed(r: Range): number {
  const today = localDate();
  if (today < r.from) return r.days;
  if (today > r.to) return r.days;
  const d = Math.round((new Date(today).getTime() - new Date(r.from).getTime()) / 86_400_000) + 1;
  return Math.max(1, d);
}

function labelForRange(p: Period, r: Range, lang: string, t: (k: string, v?: Record<string, string | number>) => string): string {
  if (p === 'month') return monthLabel(r.from.slice(0, 7), lang, true);
  if (p === 'year') return r.from.slice(0, 4);
  if (p === 'fy') return t('more.fyLabel', { a: r.from.slice(0, 4), b: r.to.slice(2, 4) });
  // same month: "13–19 Dec" (fits the one-row controls), else "28 Nov – 4 Dec"
  return `${dayLabel(r.from, lang)} – ${dayLabel(r.to, lang)}`;
}
