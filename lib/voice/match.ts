// Resolve spoken words to the user's categories and accounts. Whole-word / phonetic only, never substring.
import type { Account, Category } from '../types';
import { CATEGORY_ALIASES, CATEGORY_FALLBACK, exactLookup, phoneticLookup, termsOfLength, type LexEntry } from './lexicon.ts';
import { canon, editDistance, fuzzyBudget, phoneticKey, tokenize, wordSet } from './normalize.ts';

export type Kind = 'expense' | 'income';

/** Find the user's category for a default category name (exact, alias, then fallback chain). */
export function resolveCategoryName(name: string, kind: Kind, categories: Category[]): Category | undefined {
  let cur: string | undefined = name;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const lower = cur.toLowerCase();
    // top-level first: a built-in sub ("Petrol") must not shadow a parent with the same name
    const exact =
      categories.find((c) => c.type === kind && isRoot(c, categories) && c.name.toLowerCase() === lower) ??
      categories.find((c) => c.type === kind && c.name.toLowerCase() === lower);
    if (exact) return exact;
    const aliases = CATEGORY_ALIASES[cur] ?? [];
    for (const a of aliases) {
      const hit = categories.find((c) => c.type === kind && isRoot(c, categories) && categoryWords(c.name).includes(a));
      if (hit) return hit;
    }
    cur = CATEGORY_FALLBACK[cur];
  }
  return undefined;
}

/** Top-level (not a sub, or a sub whose parent is gone). */
const ID_SETS = new WeakMap<Category[], Set<number | undefined>>();
export function isRoot(c: Category, categories: Category[]): boolean {
  if (c.parentId == null) return true;
  let ids = ID_SETS.get(categories);
  if (!ids) {
    ids = new Set(categories.map((x) => x.id));
    ID_SETS.set(categories, ids);
  }
  return !ids.has(c.parentId);
}

const NAME_WORDS = new Map<string, string[]>();
export function categoryWords(name: string): string[] {
  let w = NAME_WORDS.get(name);
  if (!w) {
    w = tokenize(name).map(canon).filter((t) => t !== 'and' && t !== ',');
    NAME_WORDS.set(name, w);
  }
  return w;
}

function stem(w: string): string {
  return w.replace(/ies$/, 'y').replace(/(?<=[^s])es$/, 'e').replace(/s$/, '');
}

/** Strict word match for category names: same word, plural/singular, or 1 typo on long words. */
export function nameMatch(a: string, b: string): boolean {
  if (a === b || canon(a) === canon(b) || stem(a) === stem(b)) return true;
  return a.length >= 5 && b.length >= 5 && editDistance(stem(a), stem(b), 1) <= 1;
}

const GENERIC_NAME_WORDS = wordSet('other expense income my mera meri and the kharcha');

/**
 * Match words that NAME a category (e.g. "food", "snacks", "transport", "Tea & Snacks", a custom "Petrol Bike").
 * Returns the category or undefined. Only the user's category names and default aliases count, not items.
 */
export function categoryByName(
  words: string[],
  kind: Kind | null,
  categories: Category[],
  opts: { subs?: boolean } = {}
): Category | undefined {
  const ws = words.map(canon).filter((w) => w && w !== 'and');
  if (!ws.length) return undefined;
  const typed = kind ? categories.filter((c) => c.type === kind && !c.hidden) : categories.filter((c) => !c.hidden);
  // sub-categories only when the user NAMES one ("category lunch", "lunch mein"); item words refine later
  const roots = typed.filter((c) => isRoot(c, categories));
  const pool = opts.subs ? [...roots, ...typed.filter((c) => !isRoot(c, categories))] : roots;
  const joined = ws.join(' ');
  // 1. full name
  for (const c of pool) if (categoryWords(c.name).join(' ') === joined) return c;
  // 2. every spoken word is a word of the name (e.g. "snacks" -> Tea & Snacks) - top-level only
  for (const c of roots) {
    const cw = categoryWords(c.name);
    if (ws.every((w) => !GENERIC_NAME_WORDS.has(w) && cw.some((x) => nameMatch(w, x)))) return c;
  }
  // 3. default aliases ("khana" -> Food & Dining)
  for (const [def, aliases] of Object.entries(CATEGORY_ALIASES)) {
    if (aliases.includes(joined) || (ws.length === 1 && aliases.some((a) => a.length >= 4 && nameMatch(ws[0], a)))) {
      const defKind: Kind = ['Salary', 'Freelance', 'Business', 'Bonus', 'Other Income'].includes(def) ? 'income' : 'expense';
      if (kind && defKind !== kind) continue;
      const c = resolveCategoryName(def, defKind, categories);
      if (c) return c;
    }
  }
  return undefined;
}

/** Lexicon lookup for one word: exact, phonetic, then fuzzy (len >= 4). */
export function lexWord(word: string): LexEntry | undefined {
  const e = exactLookup(word);
  if (e) return e;
  if (word.length < 3 || /\d/.test(word)) return undefined;
  const p = phoneticLookup(word);
  if (p) return p;
  const budget = word.length >= 5 ? fuzzyBudget(word.length) : 0; // 4-letter words are too risky (nahi ~ nani)
  if (!budget) return undefined;
  let best: LexEntry | undefined;
  let bestD = budget + 1;
  for (let len = word.length - budget; len <= word.length + budget; len++) {
    for (const t of termsOfLength(len)) {
      if (t[0] !== word[0]) continue;
      const d = editDistance(word, t, budget);
      if (d < bestD) {
        bestD = d;
        best = exactLookup(t);
        if (d === 1 && budget === 1) break;
      }
    }
  }
  return bestD <= budget ? best : undefined;
}

// ---------------- accounts ----------------

export interface AccountHit {
  start: number;
  end: number;
  accountId: number;
  role: 'from' | 'to' | 'none';
}

const TYPE_ALIASES: Record<string, Array<Account['type']>> = {
  cash: ['cash', 'wallet'], naqd: ['cash'], naqad: ['cash'], nakad: ['cash'], jeb: ['cash', 'wallet'], wallet: ['cash', 'wallet'],
  haath: ['cash'], bank: ['bank', 'savings'], atm: ['bank'], card: ['card', 'bank'], credit_card: ['card'], debit_card: ['bank', 'card'],
  savings: ['savings', 'bank'], bachat: ['savings'],
};
const BRAND_WALLETS: Record<string, string[]> = {
  jazzcash: ['jazzcash', 'jazz_cash', 'jaz_cash', 'jazzcache', 'jazkash', 'jazcash'],
  easypaisa: ['easypaisa', 'easy_paisa', 'easypesa', 'easy_pesa', 'easypaysa', 'easy_paise', 'easypaise'],
  sadapay: ['sadapay', 'sada_pay'],
  nayapay: ['nayapay', 'naya_pay'],
  upaisa: ['upaisa', 'u_paisa'],
  meezan: ['meezan', 'mezan', 'meezan_bank'],
  hbl: ['hbl', 'habib_bank', 'h_b_l'],
  ubl: ['ubl', 'united_bank'],
  mcb: ['mcb', 'muslim_commercial'],
  alfalah: ['alfalah', 'bank_alfalah', 'al_falah'],
  allied: ['abl', 'allied', 'allied_bank'],
};
const ACCOUNT_STOP = wordSet('account acc my mera meri the main personal wallet_');

interface AccPattern { toks: string[]; compact: string; accountId: number; prio: number }

let accKey = '';
let accPatterns: AccPattern[] = [];

function buildAccountPatterns(accounts: Account[], strongItem: (w: string) => boolean): AccPattern[] {
  const key = accounts.map((a) => `${a.id}:${a.name}:${a.type}`).join('|');
  if (key === accKey) return accPatterns;
  const pats: AccPattern[] = [];
  const firstWordCount = new Map<string, number>();
  const names = accounts.map((a) => ({ a, toks: tokenize(a.name).map(canon) }));
  for (const { toks } of names) if (toks[0]) firstWordCount.set(toks[0], (firstWordCount.get(toks[0]) ?? 0) + 1);
  for (const { a, toks } of names) {
    if (a.id == null || !toks.length) continue;
    const compact = toks.join('');
    pats.push({ toks, compact, accountId: a.id, prio: 10 + toks.length });
    // brand spellings
    for (const [brand, spellings] of Object.entries(BRAND_WALLETS)) {
      if (compact.includes(brand) || spellings.some((s) => s.replace(/_/g, '') === compact)) {
        for (const s of spellings) pats.push({ toks: s.split('_'), compact: s.replace(/_/g, ''), accountId: a.id, prio: 9 });
      }
    }
    const first = toks[0];
    if (toks.length > 1 && first.length >= 3 && !ACCOUNT_STOP.has(first) && firstWordCount.get(first) === 1 && !strongItem(first)) {
      pats.push({ toks: [first], compact: first, accountId: a.id, prio: 6 });
    }
  }
  // type aliases ("cash", "bank", "jeb")
  for (const [alias, types] of Object.entries(TYPE_ALIASES)) {
    let target: Account | undefined;
    for (const t of types) {
      const ofType = accounts.filter((a) => a.type === t && a.id != null);
      if (ofType.length) {
        target = ofType.find((a) => categoryWords(a.name).includes(alias)) ?? ofType[0];
        break;
      }
    }
    if (target?.id != null) pats.push({ toks: alias.split('_'), compact: alias.replace(/_/g, ''), accountId: target.id, prio: 3 });
  }
  pats.sort((x, y) => y.toks.length - x.toks.length || y.prio - x.prio);
  accKey = key;
  accPatterns = pats;
  return pats;
}

const FROM_WORDS = wordSet('se from via through sy say by using');
const TO_WORDS = wordSet('mein into to ko andar account acc');

export function findAccounts(tokens: string[], accounts: Account[], strongItem: (w: string) => boolean): AccountHit[] {
  const pats = buildAccountPatterns(accounts, strongItem);
  const hits: AccountHit[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!/^[a-z]/.test(tokens[i])) continue;
    let matched: { end: number; id: number } | null = null;
    for (const p of pats) {
      // exact token sequence
      const n = p.toks.length;
      let ok = i + n <= tokens.length;
      for (let k = 0; ok && k < n; k++) ok = tokens[i + k] === p.toks[k];
      if (ok) { matched = { end: i + n, id: p.accountId }; break; }
      // compact match over 1..3 tokens ("jazz cash" == "jazzcash"), phonetic for long names
      for (let span = 1; span <= 3 && i + span <= tokens.length; span++) {
        if (!/^[a-z]+$/.test(tokens[i + span - 1])) break;
        const joined = tokens.slice(i, i + span).join('');
        if (joined === p.compact || (p.compact.length >= 6 && joined.length >= 6 && phoneticKey(joined) === phoneticKey(p.compact))) {
          matched = { end: i + span, id: p.accountId };
          break;
        }
      }
      if (matched) break;
    }
    if (matched) {
      const prev = tokens[i - 1] ?? '';
      const next = tokens[matched.end] ?? '';
      let role: AccountHit['role'] = 'none';
      if (prev === 'from') role = 'from';
      else if (prev === 'to' || prev === 'into') role = 'to';
      else if (FROM_WORDS.has(next)) role = 'from';
      else if (TO_WORDS.has(next)) role = 'to';
      hits.push({ start: i, end: matched.end, accountId: matched.id, role });
      i = matched.end - 1;
    }
  }
  return hits;
}
