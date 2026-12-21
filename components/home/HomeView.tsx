'use client';

// HOME: slim header (compact language button) → hero (swipe = month, tap amount = hide) → smart cards
// → quick-repeat chips → recent days (one-time swipe nudge) → budget rings.
// No controls in the hard-to-reach top corners: search lives in History's bottom bar.

import { monthData } from './month-data';
import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useSelection } from '@/components/history/useSelection';
import { DayList } from '@/components/history/DayList';
import { LangSwitch } from '@/components/shell/LangSwitch';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localMonth } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { toastError } from '@/lib/ui/toast';
import type { HomePreview } from '@/lib/use-app-data';
import { BudgetRings } from './BudgetRings';
import { EmptyState } from './EmptyState';
import { activeBook } from '@/lib/books';
import { DailyCheck } from './DailyCheck';
import { CashCalendar } from './CashCalendar';
import { HeroCard } from './HeroCard';
import { compareTxDesc, monthLabel, type DayGroup } from './helpers';
import { QuickRepeatChips } from './QuickRepeatChips';
import { SmartCards } from './SmartCards';

const BulkBar = dynamic(() => import('@/components/history/BulkBar').then(m => m.BulkBar));
const RECENT_DAYS = 3;
const RECENT_ROWS = 20;

export function HomeView({
  data,
  preview,
  fresh = false,
}: {
  data: AppData;
  preview: HomePreview | null;
  /** brand-new user (no snapshot yet): show the real empty Home at once, before the DB answers */
  fresh?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const [calendar, setCalendar] = useState(false);
  const [month, setMonth] = useState(localMonth);
  const selection = useSelection();
  const current = month === localMonth();

  const groups = useMemo(() => {
    // Keep exact daily totals, but only rank rows that could appear on Home.
    const days = new Map<string, DayGroup>();
    for (const tx of monthData(data.transactions,month).items) {
      let day = days.get(tx.date);
      if (!day) {
        day = { date: tx.date, expense: 0, income: 0, items: [] };
        days.set(tx.date, day);
      }
      if (tx.type === 'expense') day.expense += tx.amount;
      if (tx.type === 'income') day.income += tx.amount;
      const items = day.items;
      if (items.length === RECENT_ROWS && compareTxDesc(tx, items[RECENT_ROWS - 1]) >= 0) continue;
      let i = items.length;
      while (i && compareTxDesc(tx, items[i - 1]) < 0) i--;
      items.splice(i, 0, tx);
      if (items.length > RECENT_ROWS) items.pop();
    }
    const all = Array.from(days.values()).sort((a, b) => b.date.localeCompare(a.date));
    const out = [];
    let rows = 0;
    for (const g of all) {
      if (out.length >= RECENT_DAYS || rows >= RECENT_ROWS) break;
      const items = g.items.slice(0, RECENT_ROWS - rows);
      rows += items.length;
      out.push({ ...g, ...data.previewDays?.get(g.date), items });
    }
    return out;
  }, [data.transactions, data.previewDays, month]);

  const visible = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selected = useMemo(
    () => visible.filter((tx) => tx.id != null && selection.ids.has(tx.id)),
    [visible, selection.ids]
  );

  const toggleHidden = async () => {
    const s = data.settings;
    if (s.id == null) return;
    try {
      await db.settings.update(s.id, { hideBalances: !s.hideBalances });
    } catch {
      toastError(t('common.saveFailed'));
    }
  };

  const noEntries = (data.ready || fresh) && data.transactions.length === 0;

  return (
    <div className={data.settings.compactHome ? "flex flex-col gap-1" : "flex flex-col gap-4"}>
      <header className="flex items-center justify-between -mt-1 -mb-1 h-9">
        <span className="min-w-0 truncate text-[15px] font-bold tracking-tight text-slate-800 dark:text-slate-100" dir="ltr">
          {activeBook && (data.entryReady || data.ready) ? activeBook.name : "HisabFlow"}
        </span>
        <div className="ms-auto flex items-center">
          <button data-testid="open-ledger" className="flex gap-1 min-h-11 px-2 items-center text-sm font-semibold" aria-label={t('common.navHistory')} onClick={() => shell.openHistory()}><Search size={17} />{t('common.navHistory')}</button>
        </div>
        <CashCalendar empty={noEntries} open={calendar} setOpen={setCalendar} data={data} month={month} onChange={setMonth} />
        <LangSwitch className="md:hidden -me-2" compact />
      </header>

      {data.ready && <DailyCheck data={data} />}
      {noEntries ? (
        <EmptyState />
      ) : (
        <>
          {!current && <button type="button" dir="auto" onClick={() => setMonth(localMonth())}
            className="sticky top-[var(--hf-top,0px)] z-[11] min-h-11 rounded-xl bg-emerald-700 text-white text-sm font-semibold px-2">
            {lang === 'ur' ? monthLabel(month,lang,true)+' ۔ اس مہینے پر واپس' : lang === 'en'
              ? 'Viewing '+monthLabel(month,lang,true)+' — back to this month'
              : monthLabel(month,lang,true)+' — Is mahine par wapas'}
          </button>}
          <HeroCard onCalendar={() => setCalendar(true)} data={data} preview={preview} month={month} onMonthChange={setMonth} onToggleHidden={() => void toggleHidden()} />
          {data.ready && current && !data.settings.hideSmart && <SmartCards data={data} />}
          {current && !data.settings.hideQuick && <QuickRepeatChips data={data} />}

          <section inert={!data.ready} aria-busy={!data.ready} aria-label={t('home.recent')} className="flex flex-col gap-2">
            {groups.length > 0 ? (
              <DayList
                groups={groups}
                data={data}
                selection={selection}
                stickyTop={current ? "var(--hf-top, 0px)" : "calc(var(--hf-top, 0px) + 44px)"}
                tipId="row-swipe"
                tipText={t('home.tipSwipe')}
                nudgeFirst={current}
              />
            ) : (
              <div className="rounded-[22px] border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-[14px] text-slate-500 dark:text-slate-400">
                {current ? t('home.nothingThisMonth') : t('home.nothingThatMonth')}
              </div>
            )}
            {data.transactions.length > 0 && (
              <button
                type="button"
                onClick={() => shell.goTab('history')}
                className="self-center h-11 px-4 rounded-2xl inline-flex items-center gap-1.5 text-[14px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                {t('common.seeAll')}
                <ArrowRight className="w-4 h-4 rtl:-scale-x-100" strokeWidth={1.75} />
              </button>
            )}
          </section>

          {!data.settings.hideRings && <BudgetRings data={data} month={month} />}
        </>
      )}

      {selection.selecting && (
        <BulkBar
          data={data}
          selected={selected}
          onClear={selection.clear}
          allSelected={selected.length === visible.length}
          onSelectAll={() => selection.setMany(visible, selected.length !== visible.length)}
          selectAllLabel={t('home.selectAll')}
        />
      )}
    </div>
  );
}
