'use client';

// Small bottom-sheet pickers used by bulk actions and History filters.

import { DateField } from '@/components/ui/DateField';
import React, { useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { childrenOf, displayName, rootsOf } from '@/lib/categories';
import { addDays, localDate } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { DynamicIcon } from '@/lib/icons';
import type { Account, Category } from '@/lib/types';

export function CategoryPickerSheet({
  open,
  onClose,
  categories,
  types,
  selectedId,
  title,
  onPick,
  extraActions,
  allowAny,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  types: ('expense' | 'income')[];
  selectedId?: number | null;
  title: string;
  onPick: (cat: Category | null) => void;
  /** show an "Any category" option (filters) */
  extraActions?: React.ReactNode;
  allowAny?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const query = q.trim().toLowerCase();

  // [Antigravity] Group categories by parent (Food -> Breakfast/Restaurant..., Transport -> Car/Bike...),
  // with +/- collapse per group, clear search button, and zero-lag CSS (no transition-all).
  const sections = useMemo(() => {
    const out: Array<{ type: 'expense' | 'income'; groups: Array<{ root: Category; subs: Category[] }> }> = [];
    for (const type of types) {
      const roots = rootsOf(categories, type);
      const groups: Array<{ root: Category; subs: Category[] }> = [];
      for (const root of roots) {
        const subs = childrenOf(root.id, categories);
        if (!query) {
          groups.push({ root, subs });
        } else {
          const rootMatches = displayName(root, lang).toLowerCase().includes(query) || root.name.toLowerCase().includes(query);
          const matchedSubs = rootMatches
            ? subs
            : subs.filter((s) => displayName(s, lang).toLowerCase().includes(query) || s.name.toLowerCase().includes(query));
          if (rootMatches || matchedSubs.length) groups.push({ root, subs: matchedSubs });
        }
      }
      if (groups.length) out.push({ type, groups });
    }
    return out;
  }, [categories, types, query, lang]);

  return (
    <Sheet open={open} onClose={onClose} title={title} size="screen">
      {categories.length > 0 && (
        <div className="relative mb-3 mt-1">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('home.searchCategory')}
            aria-label={t('home.searchCategory')}
            className="h-11 w-full rounded-2xl bg-slate-100 ps-4 pe-10 text-[15px] outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-800"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label={t('common.close')}
              className="absolute end-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 active:bg-slate-200 dark:text-slate-400 dark:active:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {extraActions}
      {!sections.length && <p role="status" className="py-4 text-center text-sm">{t('more.helpNoResult')}</p>}
      {allowAny && (
        <button
          type="button"
          onClick={() => onPick(null)}
          className="mb-3 h-11 w-full rounded-2xl border border-slate-200 text-sm font-semibold active:bg-slate-50 dark:border-slate-700 dark:active:bg-slate-800"
        >
          {t('home.anyCategory')}
        </button>
      )}
      <div className="pb-[max(24px,env(safe-area-inset-bottom))]">
        {sections.map((sec) => (
          <div key={sec.type} className="mb-4">
            {types.length > 1 && (
              <div className="mb-2 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                {t(sec.type === 'expense' ? 'common.expense' : 'common.income')}
              </div>
            )}
            <div className="space-y-3">
              {sec.groups.map(({ root, subs }) => {
                const isCollapsed = !query && !!collapsed[root.id ?? -1];
                const tiles = allowAny ? [root, ...subs] : subs;
                return (
                  <div key={root.id ?? root.name} className="rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800" style={{ contentVisibility: 'auto' }}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onPick(root)}
                        aria-pressed={selectedId === root.id}
                        className="flex min-h-11 flex-1 min-w-0 items-center gap-2 text-start text-[14px] font-semibold text-slate-800 dark:text-slate-100"
                      >
                        <span
                          className="grid h-6 w-6 shrink-0 place-items-center rounded-lg"
                          style={{ background: `${root.color}22`, color: root.color }}
                        >
                          <DynamicIcon name={root.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 [overflow-wrap:anywhere]">{displayName(root, lang)}</span>
                        {selectedId === root.id && <Check className="size-4 shrink-0 text-emerald-600"/>}
                        {subs.length > 0 && <span className="text-[11px] font-normal text-slate-400">({subs.length})</span>}
                      </button>
                      {subs.length > 0 && !query && (
                        <button
                          type="button"
                          onClick={() => setCollapsed((p) => ({ ...p, [root.id ?? -1]: !p[root.id ?? -1] }))}
                          aria-label={t(isCollapsed ? 'home.expand' : 'home.collapse')}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {isCollapsed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                    {!isCollapsed && subs.length > 0 && (
                      <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2">
                        {tiles.map((c, idx) => (
                          <button
                            key={c.id ?? idx}
                            type="button"
                            onClick={() => onPick(c)}
                            aria-pressed={selectedId === c.id}
                            className={`flex min-h-[72px] touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl p-2 text-center transition-colors duration-100
                              ${selectedId === c.id ? 'bg-emerald-50 ring-2 ring-emerald-500 dark:bg-emerald-950/40' : 'bg-slate-50 active:bg-slate-100 dark:bg-slate-800/60 dark:active:bg-slate-800'}`}
                          >
                            <span
                              className="flex h-8 w-8 items-center justify-center rounded-xl"
                              style={{ background: `${c.color}22`, color: c.color }}
                            >
                              <DynamicIcon name={c.icon} className="h-4 w-4" />
                            </span>
                            <span className="[overflow-wrap:anywhere] text-[13px] font-medium leading-tight">
                              {allowAny && idx === 0 && subs.length > 0 ? t('home.allOf', { name: displayName(c, lang) }) : displayName(c, lang)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export function AccountPickerSheet({
  open,
  onClose,
  accounts,
  selectedId,
  title,
  onPick,
  allowAny,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  selectedId?: number | null;
  title: string;
  onPick: (acc: Account | null) => void;
  allowAny?: boolean;
}) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-1.5">
        {allowAny && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="h-12 px-4 rounded-2xl text-start text-[15px] font-medium bg-slate-50 dark:bg-slate-800/60"
          >
            {t('home.anyAccount')}
          </button>
        )}
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onPick(a)}
            aria-pressed={selectedId === a.id}
            className={`min-h-14 px-3 py-2 rounded-2xl flex items-center gap-3 text-start active:scale-[0.99] transition-transform
              ${selectedId === a.id ? 'bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500' : 'bg-slate-50 dark:bg-slate-800/60'}`}
          >
            <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${a.color}22`, color: a.color }}>
              <DynamicIcon name={a.icon} className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-[15px] font-medium">{a.name}</span>
            {selectedId === a.id && <Check className="w-5 h-5 text-emerald-600" strokeWidth={1.75} />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function DatePickerSheet({
  open,
  onClose,
  title,
  initial,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initial?: string;
  onPick: (date: string) => void;
}) {
  const t = useT();
  const today = localDate();
  const [value, setValue] = useState(initial || today);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <button
          type="button"
          disabled={!/^\d{4}-\d{2}-\d{2}$/.test(value)}
          onClick={() => onPick(value)}
          className="w-full h-12 rounded-2xl bg-emerald-600 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Check className="w-5 h-5" strokeWidth={2} /> {t('common.save')}
        </button>
      }
    >
      <div className="flex gap-2 mb-3">
        {[
          { d: today, label: t('common.today') },
          { d: addDays(today, -1), label: t('common.yesterday') },
        ].map((o) => (
          <button
            key={o.d}
            type="button"
            onClick={() => onPick(o.d)}
            className="flex-1 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold active:scale-95 transition"
          >
            {o.label}
          </button>
        ))}
      </div>
      <label className="block text-[13px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">{t('home.pickDate')}</label>
      <DateField
        value={value}
        max="2100-12-31"
        onChange={(e) => setValue(e.target.value)}
        className="w-full h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      />
    </Sheet>
  );
}
