// Tiny i18n: 3 languages, no dependency, fully static (tree-shakes nothing heavy).
// Each UI area owns ONE strings file in lib/i18n/strings/ so agents never edit the same file.
// Usage in components:  const t = useT();  t('add.saveButton')  /  t('home.todaySpent', { amount: 'Rs 50' })

import { useCallback, useSyncExternalStore } from 'react';
import { common } from './strings/common';
import { add } from './strings/add';
import { home } from './strings/home';
import { more } from './strings/more';
import { categories } from './strings/categories';

export type Lang = 'en' | 'roman' | 'ur';
export const LANGS: { id: Lang; label: string; dir: 'ltr' | 'rtl' }[] = [
  { id: 'en', label: 'English', dir: 'ltr' },
  { id: 'roman', label: 'Roman Urdu', dir: 'ltr' },
  { id: 'ur', label: 'اردو', dir: 'rtl' },
];

type Dict = Record<string, string>;
export type Strings = { en: Dict; roman: Dict; ur: Dict };

const ALL: Record<string, Strings> = { common, add, home, more, categories };

const STORAGE_KEY = 'hf:lang';
// Default English for a brand-new user; the choice is remembered once they switch.
let current: Lang = 'en';
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  const saved = window.localStorage.getItem(STORAGE_KEY) as Lang | null;
  if (saved === 'en' || saved === 'roman' || saved === 'ur') current = saved;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  current = lang;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage may be blocked (private mode) - keep in memory */
  }
  applyDocumentLang();
  listeners.forEach((l) => l());
}

/** Sets <html lang> and dir. Call once on start (also done inline in layout before paint). */
export function applyDocumentLang() {
  if (typeof document === 'undefined') return;
  const meta = LANGS.find((l) => l.id === current)!;
  document.documentElement.lang = current === 'ur' ? 'ur' : 'en';
  document.documentElement.dir = meta.dir;
}

/** key = "<area>.<name>", e.g. "add.saveButton". Falls back roman -> en -> key. */
export function translate(key: string, vars?: Record<string, string | number>, lang: Lang = current): string {
  const dot = key.indexOf('.');
  const area = ALL[key.slice(0, dot)];
  const name = key.slice(dot + 1);
  let s = area?.[lang]?.[name] ?? area?.roman?.[name] ?? area?.en?.[name] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => 'en' as Lang);
}

export function useT() {
  const lang = useLang();
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(key, vars, lang), [lang]);
}
