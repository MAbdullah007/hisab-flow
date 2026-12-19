'use client';

// HOME: thin header → hero → smart cards → quick-repeat chips → recent days → budget rings.

import React, { useMemo, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Search } from 'lucide-react';
import { BulkBar, useSelection } from '@/components/history/BulkBar';
import { DayList } from '@/components/history/DayList';
import { LangSwitch } from '@/components/shell/LangSwitch';
import { useShell } from '@/components/shell/shell-context';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { toastError } from '@/lib/ui/toast';
import type { HomePreview } from '@/lib/use-app-data';
import { BudgetRings } from './BudgetRings';
import { EmptyState } from './EmptyState';
import { HeroCard } from './HeroCard';
import { compareTxDesc, groupByDay } from './helpers';
import { MonthSwitcher } from './MonthSwitcher';
import { QuickRepeatChips } from './QuickRepeatChips';
import { SmartCards } from './SmartCards';

const RECENT_DAYS = 3;
const RECENT_ROWS = 20;

export function HomeView({ data, preview }: { data: AppData; preview: HomePreview | null }) {
  const t = useT();
  const shell = useShell();
  const [month, setMonth] = useState(localMonth);
  const selection = useSelection();
  const current = month === localMonth();

  const groups = useMemo(() => {
    const list = data.transactions.filter((tx) => tx.date.startsWith(month)).sort(compareTxDesc);
    const all = groupByDay(list);
    const out = [];
    let rows = 0;
    for (const g of all) {
      if (out.length >= RECENT_DAYS || rows >= RECENT_ROWS) break;
      const items = g.items.slice(0, RECENT_ROWS - rows);
      rows += items.length;
      out.push({ ...g, items });
    }
    return out;
  }, [data.transactions, month]);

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

  const noEntries = data.ready && data.transactions.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between -mx-2 -mt-1">
        <MonthSwitcher value={month} onChange={setMonth} />
        <div className="flex items-center">
          <LangSwitch className="md:hidden" />
          <button
            type="button"
            onClick={() => shell.openHistory({ focusSearch: true })}
            aria-label={t('common.search')}
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            <Search className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => void toggleHidden()}
            aria-label={data.settings.hideBalances ? t('home.showAmounts') : t('home.hideAmounts')}
            aria-pressed={!!data.settings.hideBalances}
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            {data.settings.hideBalances ? (
              <EyeOff className="w-5 h-5" strokeWidth={1.75} />
            ) : (
              <Eye className="w-5 h-5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </header>

      {noEntries ? (
        <EmptyState />
      ) : (
        <>
          <HeroCard data={data} preview={preview} month={month} />
          {current && <SmartCards data={data} />}
          {current && <QuickRepeatChips data={data} />}

          <section aria-label={t('home.recent')} className="flex flex-col gap-2">
            {groups.length > 0 ? (
              <DayList
                groups={groups}
                data={data}
                selection={selection}
                stickyTop="var(--hf-top, 0px)"
                tipId="row-swipe"
                tipText={t('home.tipSwipe')}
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

          <BudgetRings data={data} month={month} />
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
