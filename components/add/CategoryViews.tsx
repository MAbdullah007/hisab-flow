'use client';

// Category grid (top 8), full searchable list ("Aur…") and the "Nayi category" form.

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, LayoutGrid, Plus, Search } from 'lucide-react';
import { db } from '@/lib/db';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { useT } from '@/lib/i18n';
import { toastError } from '@/lib/ui/toast';
import type { Category } from '@/lib/types';
import { normalizeName, type CatKind } from './add-utils';
import { ICON_STROKE, SubHeader } from './ui';

export const CategoryTile = memo(function CategoryTile({
  cat,
  selected,
  onPick,
}: {
  cat: Category;
  selected: boolean;
  onPick: (c: Category) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(cat)}
      aria-pressed={selected}
      className={`flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-[0.97] ${
        selected
          ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-500/70 dark:bg-emerald-950/40'
          : 'border-transparent bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800'
      }`}
    >
      <span
        className="grid h-9 w-9 place-items-center rounded-xl"
        style={{ backgroundColor: selected ? cat.color : `${cat.color}22`, color: selected ? '#fff' : cat.color }}
        aria-hidden="true"
      >
        <DynamicIcon name={cat.icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="line-clamp-2 w-full text-center text-[12px] font-medium leading-tight text-slate-700 dark:text-slate-200">
        {cat.name}
      </span>
    </button>
  );
});

/** 4 x 2 grid of the most used categories + "Aur…" and "Nayi" buttons. */
export function CategoryGrid({
  top,
  total,
  selectedId,
  onPick,
  onMore,
  onNew,
}: {
  top: Category[];
  total: number;
  selectedId?: number;
  onPick: (c: Category) => void;
  onMore: () => void;
  onNew: () => void;
}) {
  const t = useT();
  return (
    <div>
      <div className="grid grid-cols-4 gap-2">
        {top.map((c) => (
          <CategoryTile key={c.id} cat={c} selected={c.id === selectedId} onPick={onPick} />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {total > top.length && (
          <button
            type="button"
            onClick={onMore}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-slate-50 text-[13px] font-semibold text-slate-700 active:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-800/60 dark:text-slate-200"
          >
            <LayoutGrid className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('add.moreCategories', { n: total })}
          </button>
        )}
        <button
          type="button"
          onClick={onNew}
          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 text-[13px] font-semibold text-slate-600 active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-600 dark:text-slate-300 dark:active:bg-slate-800 ${
            total > top.length ? '' : 'col-span-2'
          }`}
        >
          <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('common.newCategory')}
        </button>
      </div>
    </div>
  );
}

/** Full category list with search. Typing a name that does not exist offers to create it. */
export function CategoryPicker({
  categories,
  kind,
  selectedId,
  onPick,
  onBack,
  onNew,
}: {
  categories: Category[];
  kind: CatKind;
  selectedId?: number;
  onPick: (c: Category) => void;
  onBack: () => void;
  onNew: (name: string) => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const list = useMemo(() => categories.filter((c) => c.type === kind), [categories, kind]);
  const shown = useMemo(() => {
    const k = normalizeName(q);
    if (!k) return list;
    return list.filter((c) => c.name.toLowerCase().includes(k));
  }, [list, q]);
  const exact = shown.some((c) => normalizeName(c.name) === normalizeName(q));

  return (
    <div>
      <SubHeader title={t('add.allCategories')} onBack={onBack} backLabel={t('add.back')} />
      <label className="relative mb-3 block">
        <span className="sr-only">{t('add.searchCategory')}</span>
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          strokeWidth={ICON_STROKE}
          aria-hidden="true"
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('add.searchCategory')}
          enterKeyHint="search"
          className="h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 ps-10 pe-3 text-[15px] placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
        />
      </label>
      <div className="grid grid-cols-4 gap-2">
        {shown.map((c) => (
          <CategoryTile key={c.id} cat={c} selected={c.id === selectedId} onPick={onPick} />
        ))}
      </div>
      {q.trim() && !exact && (
        <button
          type="button"
          onClick={() => onNew(q.trim())}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 text-sm font-semibold text-emerald-800 active:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('add.createNamed', { name: q.trim() })}
        </button>
      )}
      {!q.trim() && (
        <button
          type="button"
          onClick={() => onNew('')}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-sm font-semibold text-slate-600 dark:border-slate-600 dark:text-slate-300"
        >
          <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('common.newCategory')}
        </button>
      )}
    </div>
  );
}

// Ready-made extras (names are data, shown as typed by the user later)
const PRESETS: Array<Omit<Category, 'id'>> = [
  { name: 'Biryani & Fast food', type: 'expense', icon: 'Utensils', color: '#f97316' },
  { name: 'Vegetables & Fruit', type: 'expense', icon: 'ShoppingCart', color: '#84cc16' },
  { name: 'Rickshaw / Careem', type: 'expense', icon: 'Car', color: '#06b6d4' },
  { name: 'Committee / BC', type: 'expense', icon: 'Users', color: '#8b5cf6' },
  { name: 'Charity / Zakat', type: 'expense', icon: 'HandCoins', color: '#10b981' },
  { name: 'Clothing', type: 'expense', icon: 'ShoppingBag', color: '#ec4899' },
  { name: 'Repairs', type: 'expense', icon: 'Wrench', color: '#64748b' },
  { name: 'Haircut & Salon', type: 'expense', icon: 'Scissors', color: '#f43f5e' },
  { name: 'Travel', type: 'expense', icon: 'Plane', color: '#0ea5e9' },
  { name: 'Entertainment', type: 'expense', icon: 'Music', color: '#6366f1' },
  { name: 'Rental Income', type: 'income', icon: 'Home', color: '#3b82f6' },
  { name: 'Gift / Eidi', type: 'income', icon: 'Gift', color: '#ec4899' },
  { name: 'Refund / Cashback', type: 'income', icon: 'Coins', color: '#f59e0b' },
  { name: 'Profit / Munafa', type: 'income', icon: 'TrendingUp', color: '#10b981' },
];

const ALL_ICONS = Array.from(new Set(ICON_GROUPS.flatMap((g) => g.icons)));

/** Create a category (or reuse one with the same name). Calls onCreated with the saved category. */
export function NewCategoryForm({
  kind,
  categories,
  initialName = '',
  onCreated,
  onBack,
}: {
  kind: CatKind;
  categories: Category[];
  initialName?: string;
  onCreated: (c: Category) => void;
  onBack: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(COLOR_PALETTE[categories.length % COLOR_PALETTE.length]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  const taken = useMemo(() => new Set(categories.filter((c) => c.type === kind).map((c) => normalizeName(c.name))), [categories, kind]);
  const presets = PRESETS.filter((p) => p.type === kind && !taken.has(normalizeName(p.name)));

  const create = async (draft: Omit<Category, 'id'>) => {
    const clean = draft.name.trim().replace(/\s+/g, ' ');
    if (!clean || busy) return;
    const existing = categories.find((c) => c.type === kind && normalizeName(c.name) === normalizeName(clean));
    if (existing) {
      onCreated(existing);
      return;
    }
    setBusy(true);
    try {
      const row = { ...draft, name: clean, type: kind };
      const id = (await db.categories.add(row as Category)) as number;
      onCreated({ ...row, id });
    } catch (err) {
      console.warn('[HisabFlow] add category failed', err);
      toastError(t('common.saveFailed'));
      setBusy(false);
    }
  };

  return (
    <div>
      <SubHeader title={t('common.newCategory')} onBack={onBack} backLabel={t('add.back')} />
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: color }} aria-hidden="true">
          <DynamicIcon name={icon} className="h-6 w-6" />
        </span>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('add.categoryName')}</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create({ name, icon, color, type: kind });
            }}
            maxLength={40}
            placeholder={t('add.categoryNamePh')}
            enterKeyHint="done"
            className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] font-medium placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
          />
        </label>
      </div>

      <p className="mt-4 mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300">{t('add.pickIcon')}</p>
      <div className="grid grid-cols-6 gap-2">
        {ALL_ICONS.map((ic) => (
          <button
            key={ic}
            type="button"
            onClick={() => setIcon(ic)}
            aria-label={ic}
            aria-pressed={icon === ic}
            className={`grid h-11 w-full place-items-center rounded-xl transition-colors ${
              icon === ic ? 'text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
            style={icon === ic ? { backgroundColor: color } : undefined}
          >
            <DynamicIcon name={ic} className="h-5 w-5" />
          </button>
        ))}
      </div>

      <p className="mt-4 mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300">{t('add.pickColor')}</p>
      <div className="flex flex-wrap gap-2.5">
        {COLOR_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            aria-label={t('add.colorN', { n: COLOR_PALETTE.indexOf(c) + 1 })}
            aria-pressed={color === c}
            className={`grid h-9 w-9 place-items-center rounded-full ${color === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''}`}
            style={{ backgroundColor: c }}
          >
            {color === c && <Check className="h-4 w-4 text-white" strokeWidth={2.5} aria-hidden="true" />}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={!name.trim() || busy}
        onClick={() => void create({ name, icon, color, type: kind })}
        className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white active:bg-emerald-700 disabled:opacity-50"
      >
        <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
        {t('add.createCategory')}
      </button>

      {presets.length > 0 && (
        <>
          <p className="mt-6 mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300">{t('add.readyMade')}</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => void create(p)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <DynamicIcon name={p.icon} className="h-4 w-4" style={{ color: p.color }} />
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
