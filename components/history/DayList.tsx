'use client';

// Day-grouped entry list with sticky day headers + day subtotals. Shared by Home and History.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import { Tip } from '@/components/ui/Tip';
import { Amount, dayTitle, haptic, useMoney, type DayGroup } from '@/components/home/helpers';
import { TxRow } from '@/components/home/TxRow';
import type { AppData } from '@/lib/app-data';
import { localDate } from '@/lib/date';
import { useLang, translate } from '@/lib/i18n';
import type { Account, Category, Transaction } from '@/lib/types';
import { deleteOne, duplicateToToday } from './tx-actions';
import { confirmSheet } from '@/lib/ui/confirm';
import type { useSelection } from './BulkBar';
import { categoryLabel } from '@/lib/categories';

type Selection = ReturnType<typeof useSelection>;

// One-time swipe nudge on the first row (Home): the row slides a little to show Edit/Delete behind it.
const NUDGE_KEY = 'hisabflow:swipe-nudge:v1';
const nudgeSeen = () => {
  try {
    return localStorage.getItem(NUDGE_KEY) === '1';
  } catch {
    return true;
  }
};
const markNudgeSeen = () => {
  try {
    localStorage.setItem(NUDGE_KEY, '1');
  } catch {
    // ignore
  }
};

function DayListImpl({
  groups,
  visibleRows = Infinity,
  data,
  selection,
  stickyTop = '0px',
  tipId,
  tipText,
  nudgeFirst = false,
}: {
  groups: DayGroup[];
  visibleRows?: number;
  data: AppData;
  selection: Selection;
  /** CSS length for the sticky day header offset */
  stickyTop?: string;
  /** optional one-time tip shown on the first row */
  tipId?: string;
  tipText?: string;
  /** play the one-time swipe nudge on the first row */
  nudgeFirst?: boolean;
}) {
  const lang = useLang();
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(key, vars, lang), [lang]);
  const shell = useShell();
  const m = useMoney(data.settings);
  const today = localDate();

  const catMap = useMemo(() => {
    const raw = new Map<number, Category>();
    for (const c of data.categories) if (c.id != null) raw.set(c.id, c);
    // row label: translated name, "Food › Lunch" for sub-categories (stable objects, rows stay memoised)
    const map = new Map<number, Category>();
    for (const [id, c] of raw) map.set(id, { ...c, name: categoryLabel(c, raw, lang) });
    return map;
  }, [data.categories, lang]);
  const accMap = useMemo(() => {
    const map = new Map<number, Account>();
    for (const a of data.accounts) if (a.id != null) map.set(a.id, a);
    return map;
  }, [data.accounts]);

  const { start, toggle, setMany, selecting, ids } = selection;
  const settings = data.settings;
  const ready = data.ready;
  const { openAdd } = shell;

  const [nudging, setNudging] = useState(false);
  const canNudge = nudgeFirst && shell.tipsEnabled && ready && !selecting && groups.length > 0;
  useEffect(() => {
    if (!canNudge || nudgeSeen()) return;
    const id = window.setTimeout(() => {
      markNudgeSeen();
      setNudging(true);
    }, 900);
    return () => window.clearTimeout(id);
  }, [canNudge]);
  useEffect(() => {
    if (!nudging) return;
    const id = window.setTimeout(() => setNudging(false), 6000);
    return () => window.clearTimeout(id);
  }, [nudging]);

  const onTap = useCallback(
    (tx: Transaction) => {
      if (!ready) return;
      openAdd({ editingTx: tx });
    },
    [openAdd, ready]
  );
  const onLongPress = useCallback(
    (tx: Transaction) => {
      if (!ready) return;
      haptic(settings, 15);
      if (selecting) toggle(tx);
      else start(tx);
    },
    [ready, settings, selecting, toggle, start]
  );
  const [removing, setRemoving] = useState<Set<number>>(() => new Set());
  // Hide a confirmed deletion immediately, and bring it back if the write fails.
  useEffect(() => {
    if (!removing.size) return;
    // A rapid Undo can coalesce the removal and restoration into a single live query.
    const visible = new Set(groups.flatMap(g => g.items.map(tx => tx.id)));
    if ([...removing].some(id => !visible.has(id))) {
      const timer = setTimeout(() => setRemoving(prev => new Set([...prev].filter(id => visible.has(id)))), 0);
      return () => clearTimeout(timer);
    }
  }, [groups, removing]);
  useEffect(() => {
    if (!removing.size) return;
    const timer = setTimeout(() => setRemoving(new Set()), 1200);
    return () => clearTimeout(timer);
  }, [removing]);
  const onSwipeDelete = useCallback(
    (tx: Transaction) => {
      if (!ready) return;
      haptic(settings, 10);
      // always ask first, so a swipe never deletes by surprise
      void (async () => {
        const ok = await confirmSheet({
          title: t('common.deleteNameQ', { name: tx.title || m.money(tx.amount) }),
          message: m.money(tx.amount),
          confirmLabel: t('common.delete'),
          tone: 'danger',
        });
        if (!ok || tx.id == null) return;
        const id = tx.id;
        setRemoving(prev => new Set(prev).add(id));
        if (!await deleteOne(tx)) setRemoving(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      })();
    },
    [ready, settings, t, m]
  );
  const onSwipeDuplicate = useCallback(
    (tx: Transaction) => {
      if (!ready) return;
      haptic(settings, 10);
      void (async () => {
        const ok = await confirmSheet({
          title: t('home.duplicateQ', { title: tx.title || m.money(tx.amount), amount: m.money(tx.amount) }),
          confirmLabel: t('home.duplicate'),
        });
        if (ok) await duplicateToToday(tx);
      })();
    },
    [ready, settings, t, m]
  );
  const labels = useMemo(
    () => ({
      delete: t('common.delete'),
      duplicate: t('home.duplicate'),
      transfer: t('common.transfer'),
      rowHint: t('home.rowHint'),
      edit: t('common.edit'),
    }),
    [t]
  );

  const offsets = useMemo(() => {
    let index = 0;
    const starts = [];
    for (const group of groups) {
      starts.push(index);
      index += group.items.length;
    }
    return starts;
  }, [groups]);
  return (
    <div className="flex flex-col gap-3">
      {groups.map((g, gi) => {
        const allOn = selecting && g.items.every((x) => x.id != null && ids.has(x.id));
        return (
          <section
            key={g.date}
            className="rounded-[22px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            aria-label={dayTitle(g.date, lang, t, today)}
          >
            <div
              className="sticky z-10 flex flex-wrap items-center gap-x-2 px-3 min-h-10 rounded-t-[22px] bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800"
              style={{ top: stickyTop }}
            >
              <h3 data-hf-day="" className="grow text-[13px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                {dayTitle(g.date, lang, t, today)}
              </h3>
              {selecting ? (
                <button
                  type="button"
                  onClick={() => setMany(g.items, !allOn)}
                  className="h-8 px-2.5 -me-2 rounded-xl inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"
                >
                  <CheckCheck className="w-4 h-4" strokeWidth={1.75} />
                  {allOn ? t('home.selectNone') : t('home.selectDay')}
                </button>
              ) : (
                <span className="text-[13px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                  {g.income > 0 && (
                    <Amount className="text-emerald-600 dark:text-emerald-400 font-medium">+{m.money(g.income)}</Amount>
                  )}
                  {g.expense > 0 && <Amount className="font-semibold text-slate-700 dark:text-slate-200">{m.money(g.expense)}</Amount>}
                </span>
              )}
              {gi === 0 && tipId && tipText && (
                <Tip
                  id={tipId}
                  text={tipText}
                  side="bottom"
                  align="center"
                  enabled={shell.tipsEnabled && ready && !selecting}
                  delay={1400}
                />
              )}
            </div>
            {gi === 0 && nudging && (
              <p data-hf-transient="" className="px-4 pt-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-400 motion-safe:animate-[hf-fade_200ms_ease-out]">
                {t('home.swipeHint')}
              </p>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-b-[22px] overflow-hidden">
              {g.items.slice(0, Math.max(0, visibleRows - offsets[gi])).map((tx, ti) => {
                if (tx.id != null && removing.has(tx.id)) return null;
                return (
                  <div key={tx.id ?? `${tx.createdAt}-${tx.title}`}>
                    <TxRow
                      tx={tx}
                      category={tx.categoryId != null ? catMap.get(tx.categoryId) : undefined}
                      account={accMap.get(tx.accountId)}
                      toAccount={tx.toAccountId != null ? accMap.get(tx.toAccountId) : undefined}
                      amountText={m.money(tx.amount)}
                      selecting={selecting}
                      selected={tx.id != null && ids.has(tx.id)}
                      onTap={onTap}
                      onLongPress={onLongPress}
                      onToggle={toggle}
                      onSwipeDelete={onSwipeDelete}
                      onSwipeDuplicate={onSwipeDuplicate}
                      labels={labels}
                      nudge={nudging && gi === 0 && ti === 0}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const DayList = React.memo(DayListImpl);
