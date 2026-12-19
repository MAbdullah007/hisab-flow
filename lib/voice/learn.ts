// Learn from the user's own history: title words -> latest category/account.
// User history beats the built-in lexicon.
import type { Category, Transaction } from '../types';
import { canon, tokenize, wordSet } from './normalize.ts';

export interface LearnedHit {
  categoryId?: number;
  accountId: number;
  type: Transaction['type'];
  count: number;
  last: number; // createdAt of latest use
}

export interface Learned {
  words: Map<string, LearnedHit>;
  titles: Map<string, LearnedHit>;
  customCats: Map<string, number>; // word of a custom category name -> id
  defaultAccountId?: number; // most used account recently
  recent: Transaction[]; // newest first (createdAt, then id)
}

const TOKS = new WeakMap<Transaction, { title: string; toks: string[] }>();

/** Canon title tokens of a transaction (cached per object). */
export function titleTokens(tx: Transaction): string[] {
  const hit = TOKS.get(tx);
  if (hit && hit.title === tx.title) return hit.toks;
  const toks = tokenize(tx.title || '').map(canon);
  TOKS.set(tx, { title: tx.title, toks });
  return toks;
}

const DEFAULT_NAMES = new Set([
  'food & dining', 'tea & snacks', 'groceries', 'home & rent', 'bills & utilities', 'transport', 'fuel',
  'health & meds', 'shopping', 'mobile & net', 'family & kids', 'gifts & charity', 'education', 'fitness & gym',
  'other expense', 'salary', 'freelance', 'business', 'bonus', 'other income',
]);

export const LEARN_STOP = wordSet('ka ki ke ko se ne mein pe par per aur and the for wala wali wale from with of to in on liye kharcha expense payment paid bill rs entry diye kiya kiye liya mila mili new naya nayi other misc');

let cacheKey = '';
let cache: Learned | null = null;

export function titleKey(title: string): string {
  return tokenize(title).map(canon).filter((t) => !/^\d/.test(t)).join(' ');
}

export function getLearned(transactions: Transaction[], categories: Category[]): Learned {
  const last = transactions.length ? transactions[transactions.length - 1] : undefined;
  const key = `${transactions.length}:${last?.id ?? ''}:${last?.createdAt ?? ''}:${categories.length}:${categories.map((c) => c.id).join(',').length}`;
  if (cache && key === cacheKey) return cache;

  const words = new Map<string, LearnedHit>();
  const titles = new Map<string, LearnedHit>();
  const accCount = new Map<number, number>();
  const sorted = transactions.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const recentFrom = Math.max(0, sorted.length - 60);
  sorted.forEach((tx, idx) => {
    if (idx >= recentFrom && tx.type !== 'transfer') accCount.set(tx.accountId, (accCount.get(tx.accountId) ?? 0) + 1);
    if (tx.type === 'transfer' || !tx.title) return;
    const tk = titleTokens(tx).filter((t) => !/^\d/.test(t)).join(' ');
    if (!tk) return;
    const put = (m: Map<string, LearnedHit>, k: string) => {
      const prev = m.get(k);
      m.set(k, {
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        type: tx.type,
        count: (prev?.count ?? 0) + 1,
        last: tx.createdAt || 0,
      });
    };
    put(titles, tk);
    for (const w of new Set(tk.split(' '))) {
      if (w.length < 3 || LEARN_STOP.has(w)) continue;
      put(words, w);
    }
  });

  const customCats = new Map<string, number>();
  for (const c of categories) {
    // built-ins (keyed, not renamed by the user) are not "your" words; lexicon + keys cover them
    if (c.id == null || (c.key && !c.customName) || DEFAULT_NAMES.has(c.name.toLowerCase())) continue;
    const toks = tokenize(c.name).map(canon).filter((t) => t.length >= 3 && t !== 'and');
    for (const t of toks) if (!customCats.has(t)) customCats.set(t, c.id);
    const joined = toks.join('_');
    if (joined) customCats.set(joined, c.id);
  }

  let defaultAccountId: number | undefined;
  let best = 0;
  for (const [id, n] of accCount) if (n > best) { best = n; defaultAccountId = id; }

  const recent = sorted.filter((t) => t.id != null).reverse();
  recent.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || (b.id ?? 0) - (a.id ?? 0));
  cache = { words, titles, customCats, defaultAccountId, recent };
  cacheKey = key;
  return cache;
}
