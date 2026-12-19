// Category helpers (v4 sub-categories). Display names, parent/child lookups, ordering.

import { getLang, type Lang } from './i18n';
import { categories as CAT_STRINGS } from './i18n/strings/categories';
import type { Category } from './types';

/** Shown name: translated built-in label (unless the user renamed it), else the stored name. */
export function displayName(cat: Pick<Category, 'name' | 'key' | 'customName'> | undefined | null, lang: Lang = getLang()): string {
  if (!cat) return '';
  if (cat.key && !cat.customName) {
    const s = CAT_STRINGS[lang]?.[cat.key] ?? CAT_STRINGS.en[cat.key];
    if (s) return s;
  }
  return cat.name;
}

type CatList = readonly Category[] | Map<number, Category>;

function find(all: CatList, id: number | undefined): Category | undefined {
  if (id == null) return undefined;
  return all instanceof Map ? all.get(id) : all.find((c) => c.id === id);
}

/** The parent (top-level) category. A sub whose parent was deleted counts as its own root. */
export function rootOf(cat: Category | undefined, all: CatList): Category | undefined {
  if (!cat || cat.parentId == null) return cat;
  return find(all, cat.parentId) ?? cat;
}

/** Root id for a category id (for roll-ups). */
export function rootIdOf(id: number | undefined, all: CatList): number | undefined {
  const c = find(all, id);
  return c ? rootOf(c, all)?.id : id;
}

export function isSub(cat: Category | undefined, all: CatList): boolean {
  return !!cat && cat.parentId != null && !!find(all, cat.parentId);
}

/** Sub-categories of a parent, in default order (hidden ones left out unless asked). */
export function childrenOf(id: number | undefined, all: readonly Category[], includeHidden = false): Category[] {
  if (id == null) return [];
  return sortCategories(all.filter((c) => c.parentId === id && (includeHidden || !c.hidden)));
}

/** "Food › Lunch" (or "Food" for a parent). */
export function categoryLabel(cat: Category | undefined, all: CatList, lang: Lang = getLang()): string {
  if (!cat) return '';
  const root = rootOf(cat, all);
  if (!root || root === cat) return displayName(cat, lang);
  return `${displayName(root, lang)} › ${displayName(cat, lang)}`;
}

/** Built-ins by their default order, then the user's own (by creation). */
export function sortCategories<T extends Category>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6) || (a.id ?? 0) - (b.id ?? 0));
}

/** Top-level, visible categories of one type, in default order. */
export function rootsOf(all: readonly Category[], type: 'expense' | 'income'): Category[] {
  const ids = new Set(all.map((c) => c.id));
  return sortCategories(all.filter((c) => c.type === type && !c.hidden && (c.parentId == null || !ids.has(c.parentId))));
}
