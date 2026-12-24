'use client';

// Category grid (top 8), full searchable list ("Aur…") and the "Nayi category" form.

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, LayoutGrid, Plus, Search } from 'lucide-react';
import { db } from '@/lib/db';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import { childrenOf, displayName, rootsOf } from '@/lib/categories';
import { useLang, useT } from '@/lib/i18n';
import { toastError } from '@/lib/ui/toast';
import type { Category } from '@/lib/types';
import { normalizeName, type CatKind } from './add-utils';
import { ICON_STROKE, SubHeader, useLongPress } from './ui';

export const CategoryTile = memo(function CategoryTile({
  cat,
  label,
  selected,
  onPick,
  onLong,
}: {
  cat: Category;
  label: string;
  selected: boolean;
  onPick: (c: Category) => void;
  /** long-press (power users: save at once) */
  onLong?: (c: Category) => void;
}) {
  const lp = useLongPress(
    () => onPick(cat),
    () => (onLong ?? onPick)(cat),
    450
  );
  return (
    <button
      type="button"
      {...lp}
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 84px' }}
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
      <span className="[overflow-wrap:anywhere] w-full text-center text-[12px] font-medium leading-tight text-slate-700 dark:text-slate-200">
        {label}
      </span>
    </button>
  );
});

/** 4 x 2 grid of the most used (top-level) categories + "Aur…" and "Nayi" buttons. */
export function CategoryGrid({
  top,
  total,
  selectedId,
  onPick,
  onLong,
  onMore,
  onNew,
  onNewNamed,
  categories,
  kind,
  children,
}: {
  top: Category[];
  /** all categories + kind: the search box filters right here, no extra screen */
  categories?: Category[];
  kind?: CatKind;
  onNewNamed?: (name: string) => void;
  total: number;
  selectedId?: number;
  onPick: (c: Category) => void;
  onLong?: (c: Category) => void;
  onMore: () => void;
  onNew: () => void;
  /** sub-category chips, shown right under the tiles so the keypad never hides them */
  children?: React.ReactNode;
}) {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const inline = !!categories && !!kind;
  return (
    <div>
      {inline ? (
        <label className="relative mb-2 block">
          <span className="sr-only">{t('add.searchCategory')}</span>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={ICON_STROKE} aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('add.searchCategory')}
            enterKeyHint="search"
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 ps-10 pe-3 text-[15px] placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
          />
        </label>
      ) : (
        <button type="button" onClick={onMore} className="mb-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-slate-100 px-3 text-sm dark:bg-slate-800"><Search className="h-4 w-4" />{t('add.searchCategory')}</button>
      )}
      {inline && q.trim() ? (
        <CategoryResults categories={categories} kind={kind} selectedId={selectedId} q={q} onPick={(c) => { setQ(''); onPick(c); }} onNew={(name) => (onNewNamed ? onNewNamed(name) : onNew())} />
      ) : <>
      <div className="grid grid-cols-3 min-[380px]:grid-cols-4 gap-2">
        {top.map((c) => (
          <CategoryTile key={c.id} cat={c} label={displayName(c, lang)} selected={c.id === selectedId} onPick={onPick} onLong={onLong} />
        ))}
      </div>
      {children}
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
      </>}
    </div>
  );
}

const chipBase =
  'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-[0.97]';

/** Horizontal row of a parent's sub-categories ("Lunch", "Dinner"… + "Nayi"). Renders nothing without subs. */
export function SubChips({
  parent,
  subs,
  selectedId,
  onPick,
  onNew,
}: {
  parent: Category;
  subs: Category[];
  selectedId?: number;
  onPick: (c: Category) => void;
  onNew: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const parentName = displayName(parent, lang);
  return (
    <div className="mt-2" role="group" aria-label={t('add.subOf', { name: parentName })}>
      <div className="flex flex-wrap gap-2 pb-1">
        {subs.map((c) => {
          const on = c.id === selectedId;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(c)}
              className={`${chipBase} ${
                on
                  ? 'border-transparent text-white'
                  : 'border-slate-200 bg-white text-slate-700 active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
              style={on ? { backgroundColor: parent.color } : undefined}
            >
              {on && <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
              {displayName(c, lang)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onNew}
          aria-label={t('add.newSubAria', { name: parentName })}
          className={`${chipBase} border-dashed border-slate-300 text-slate-600 active:bg-slate-50 dark:border-slate-600 dark:text-slate-300`}
        >
          <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('add.newSub')}
        </button>
      </div>
    </div>
  );
}

/** Matching parents with their subs nested. Typing a name that does not exist offers to create it. */
export function CategoryResults({
  categories,
  kind,
  selectedId,
  q,
  onPick,
  onNew,
}: {
  categories: Category[];
  kind: CatKind;
  selectedId?: number;
  q: string;
  onPick: (c: Category) => void;
  onNew: (name: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  const groups = useMemo(
    () => rootsOf(categories, kind).map((root) => ({ root, subs: childrenOf(root.id, categories) })),
    [categories, kind]
  );
  const deferred = React.useDeferredValue(q);
  const { shown, exact, k } = useMemo(() => {
  const k = normalizeName(deferred);
  const matches = (c: Category) => {
    const shown = displayName(c, lang).toLowerCase();
    return shown.includes(k) || c.name.toLowerCase().includes(k);
  };
  const shown = k
    ? groups
        .map(({ root, subs }) => (matches(root) ? { root, subs } : { root, subs: subs.filter(matches) }))
        .filter((g) => matches(g.root) || g.subs.length > 0)
    : groups;
  const exact =
    !!k &&
    groups.some(
      (g) =>
        normalizeName(displayName(g.root, lang)) === k ||
        normalizeName(g.root.name) === k ||
        g.subs.some((c) => normalizeName(displayName(c, lang)) === k || normalizeName(c.name) === k)
    );
  return { shown, exact, k };
  }, [groups, lang, deferred]);

  return (
    <>
      <ul className="space-y-1" inert={deferred !== q}>
        {shown.map(({ root, subs }) => {
          const on = root.id === selectedId;
          return (
            <li key={root.id} style={{contentVisibility:'auto', containIntrinsicSize: 'auto 96px'}}>
              <button
                type="button"
                onClick={() => onPick(root)}
                aria-pressed={on}
                className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  on ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'active:bg-slate-50 dark:active:bg-slate-800/60'
                }`}
              >
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                  style={{ backgroundColor: `${root.color}22`, color: root.color }}
                  aria-hidden="true"
                >
                  <DynamicIcon name={root.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                  {displayName(root, lang)}
                </span>
                {on && <Check className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.5} aria-hidden="true" />}
              </button>
              {subs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 ps-14 pe-1 pb-2">
                  {subs.map((c) => {
                    const sOn = c.id === selectedId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onPick(c)}
                        aria-pressed={sOn}
                        className={`inline-flex min-h-9 items-center rounded-full border px-3 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                          sOn
                            ? 'border-transparent text-white'
                            : 'border-slate-200 bg-white text-slate-700 active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                        style={sOn ? { backgroundColor: root.color } : undefined}
                      >
                        {displayName(c, lang)}
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {k && shown.length === 0 && <p className="py-3 text-center text-[13px] text-slate-500 dark:text-slate-400">{t('add.noMatch')}</p>}
      {q === deferred && q.trim() && !exact && (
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
    </>
  );
}

/** Full list ("All categories") with its own search box. */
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
      <CategoryResults categories={categories} kind={kind} selectedId={selectedId} q={q} onPick={onPick} onNew={onNew} />
    </div>
  );
}

// Ready-made extras (names are data, shown as typed by the user later)
const PRESETS: Array<Omit<Category, 'id'>> = [
  { name: 'Cigarette & Paan', type: 'expense', icon: 'Tag', color: '#64748b' },
  { name: 'Pets', type: 'expense', icon: 'HeartPulse', color: '#f97316' },
  { name: 'Laundry & Dhobi', type: 'expense', icon: 'Home', color: '#06b6d4' },
  { name: 'Courier & Parcel', type: 'expense', icon: 'Receipt', color: '#8b5cf6' },
  { name: 'Insurance', type: 'expense', icon: 'ShieldCheck', color: '#0ea5e9' },
  { name: 'Car / Bike', type: 'expense', icon: 'Wrench', color: '#475569' },
  { name: 'Refund / Cashback', type: 'income', icon: 'Coins', color: '#f59e0b' },
  { name: 'Pension', type: 'income', icon: 'Landmark', color: '#3b82f6' },
  { name: 'Sold something', type: 'income', icon: 'HandCoins', color: '#10b981' },
];

const ALL_ICONS = Array.from(new Set(ICON_GROUPS.flatMap((g) => g.icons)));

/** Create a category (or reuse one with the same name). Calls onCreated with the saved category. */
export function NewCategoryForm({
  kind,
  categories,
  initialName = '',
  initialParentId,
  onCreated,
  onBack,
}: {
  kind: CatKind;
  categories: Category[];
  initialName?: string;
  /** create a sub-category under this parent (user can change it) */
  initialParentId?: number;
  onCreated: (c: Category) => void;
  onBack: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const roots = useMemo(() => rootsOf(categories, kind), [categories, kind]);
  const [parentId, setParentId] = useState<number | undefined>(
    initialParentId != null && roots.some((r) => r.id === initialParentId) ? initialParentId : undefined
  );
  const parent = parentId != null ? roots.find((r) => r.id === parentId) : undefined;
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(COLOR_PALETTE[categories.length % COLOR_PALETTE.length]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  const taken = useMemo(() => new Set(categories.filter((c) => c.type === kind).map((c) => normalizeName(c.name))), [categories, kind]);
  const draftOf = (): Omit<Category, 'id'> =>
    parent ? { name, icon: parent.icon, color: parent.color, type: kind, parentId: parent.id } : { name, icon, color, type: kind };
  const presets = PRESETS.filter((p) => p.type === kind && !taken.has(normalizeName(p.name)));

  const create = async (draft: Omit<Category, 'id'>) => {
    const clean = draft.name.trim().replace(/\s+/g, ' ');
    if (!clean || busy) return;
    const pid = draft.parentId;
    const key = normalizeName(clean);
    const existing = categories.find(
      (c) =>
        c.type === kind &&
        (c.parentId ?? undefined) === pid &&
        (normalizeName(c.name) === key || normalizeName(displayName(c, lang)) === key)
    );
    if (existing) {
      if (existing.hidden && existing.id != null) {
        try {
          await db.categories.update(existing.id, { hidden: false });
        } catch {
          /* still usable even if the flag did not save */
        }
      }
      onCreated({ ...existing, hidden: false });
      return;
    }
    setBusy(true);
    try {
      const row: Omit<Category, 'id'> = { ...draft, name: clean, type: kind };
      if (pid == null) delete row.parentId;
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
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white"
          style={{ backgroundColor: parent ? parent.color : color }}
          aria-hidden="true"
        >
          <DynamicIcon name={parent ? parent.icon : icon} className="h-6 w-6" />
        </span>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('add.categoryName')}</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create(draftOf());
            }}
            maxLength={40}
            placeholder={t('add.categoryNamePh')}
            enterKeyHint="done"
            className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] font-medium placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
          />
        </label>
      </div>

      <p className="mt-4 mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300">{t('add.parentLabel')}</p>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="radiogroup" aria-label={t('add.parentLabel')}>
        {[undefined, ...roots].map((r) => {
          const on = (r?.id ?? undefined) === parentId;
          return (
            <button
              key={r?.id ?? 'none'}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setParentId(r?.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${
                on
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {r && <DynamicIcon name={r.icon} className="h-4 w-4" style={{ color: r.color }} />}
              {r ? displayName(r, lang) : t('add.parentNone')}
            </button>
          );
        })}
      </div>

      {!parent && (
        <>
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
        </>
      )}

      <button
        type="button"
        disabled={!name.trim() || busy}
        onClick={() => void create(draftOf())}
        className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white active:bg-emerald-700 disabled:opacity-50"
      >
        <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
        {t('add.createCategory')}
      </button>

      {!parent && presets.length > 0 && (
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
