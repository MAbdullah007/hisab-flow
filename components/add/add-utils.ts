// Pure helpers for the Add sheet, Voice sheet and Bulk add (no React, no DB writes).

import { rootIdOf, rootsOf } from '@/lib/categories';
import { addDays, parseLocalDate } from '@/lib/date';
import { formatNumber, type NumberFormat } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import type { Category, Transaction, TransactionType } from '@/lib/types';

export type AddMode = TransactionType | 'udhaar';
export type CatKind = 'expense' | 'income';

export const kindOf = (t: TransactionType | AddMode): CatKind => (t === 'income' ? 'income' : 'expense');

// ------------------------------------------------------------------ calculator

const OPS = ['+', '-', '*', '/'];
const MAX_INT_DIGITS = 10;

/** Evaluate "200+150-50" (also * and /). Trailing operator is ignored. Never throws. */
export function evaluateExpression(expr: string): number {
  const cleaned = expr.replace(/[^0-9+\-*/.]/g, '').replace(/[+\-*/.]+$/, '');
  if (!cleaned) return 0;
  const tokens = cleaned.match(/(\d+(?:\.\d+)?|\.\d+|[+\-*/])/g);
  if (!tokens) return 0;
  // first pass: * and /
  const stack: (number | string)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '*' || tok === '/') {
      const prev = Number(stack.pop() ?? 0);
      const next = Number(tokens[i + 1] ?? 0);
      stack.push(tok === '*' ? prev * next : next === 0 ? 0 : prev / next);
      i += 1;
    } else if (tok === '+' || tok === '-') {
      stack.push(tok);
    } else {
      stack.push(parseFloat(tok));
    }
  }
  let result = typeof stack[0] === 'number' ? (stack[0] as number) : 0;
  for (let j = 1; j < stack.length; j += 2) {
    const op = stack[j];
    const val = Number(stack[j + 1] ?? 0);
    if (op === '+') result += val;
    else if (op === '-') result -= val;
  }
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : 0;
}

export const hasOperator = (expr: string) => /\d[+\-*/]/.test(expr);

/** Apply one keypad key to the expression. Keys: 0-9, 000, ., +, -, *, /, back, clear. */
export function pressKey(expr: string, key: string): string {
  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);
  const last = expr.slice(-1);
  const segment = expr.split(/[+\-*/]/).pop() ?? '';
  if (OPS.includes(key)) {
    if (!expr) return '';
    if (last === '.') return expr.slice(0, -1) + key;
    if (OPS.includes(last)) return expr.slice(0, -1) + key;
    return expr + key;
  }
  if (key === '.') {
    if (segment.includes('.')) return expr;
    return expr + (segment === '' ? '0.' : '.');
  }
  if (key === '000') {
    if (!segment || segment === '0' || segment.includes('.')) return expr;
    if (segment.replace('.', '').length + 3 > MAX_INT_DIGITS) return expr;
    return expr + '000';
  }
  if (/^\d$/.test(key)) {
    if (segment.includes('.')) {
      const dec = segment.split('.')[1] ?? '';
      if (dec.length >= 2) return expr;
      return expr + key;
    }
    if (segment.length >= MAX_INT_DIGITS) return expr;
    if (segment === '0') return expr.slice(0, -1) + key; // "0" -> "5"
    return expr + key;
  }
  return expr;
}

/** "150000+2500.5" -> "1,50,000 + 2,500.5" (keeps a trailing "." while typing). */
export function formatExpression(expr: string, fmt: NumberFormat): string {
  return expr
    .split(/([+\-*/])/)
    .map((part) => {
      if (OPS.includes(part)) return ` ${part === '-' ? '−' : part === '*' ? '×' : part === '/' ? '÷' : '+'} `;
      if (!part) return '';
      const [int, dec] = part.split('.');
      const g = int ? formatNumber(Number(int), fmt) : '0';
      return dec !== undefined ? `${g}.${dec}` : g;
    })
    .join('');
}

// ------------------------------------------------------------------ categories

/**
 * Top-level categories of one kind ranked by use (recent use counts more). Entries under a sub-category
 * count for its parent. Ties keep the default order (built-ins first, then the user's own).
 */
export function rankCategories(
  categories: Category[],
  transactions: Transaction[],
  kind: CatKind,
  today: string
): Category[] {
  const recentFrom = addDays(today, -90);
  const byId = new Map<number, Category>();
  for (const c of categories) if (c.id != null) byId.set(c.id, c);
  const score = new Map<number, number>();
  for (const tx of transactions) {
    if (tx.categoryId == null || tx.type === 'transfer' || kindOf(tx.type) !== kind) continue;
    const id = rootIdOf(tx.categoryId, byId) ?? tx.categoryId;
    const w = tx.date >= recentFrom ? 1 : 0.25;
    score.set(id, (score.get(id) ?? 0) + w);
  }
  const list = rootsOf(categories, kind).filter((c) => c.id != null);
  if (list.some(c => (c.order ?? 0) < 0)) return list;
  const order = new Map(list.map((c, i) => [c.id as number, i]));
  return list.sort(
    (a, b) =>
      (score.get(b.id as number) ?? 0) - (score.get(a.id as number) ?? 0) ||
      (order.get(a.id as number) ?? 0) - (order.get(b.id as number) ?? 0)
  );
}

/** "Other Expense" / "Other Income" style fallback (top-level), else the first of that kind. */
export function fallbackCategory(categories: Category[], kind: CatKind): Category | undefined {
  const ofKind = rootsOf(categories, kind);
  return (
    ofKind.find((c) => c.key === (kind === 'income' ? 'other_inc' : 'other_exp')) ??
    ofKind.find((c) => /^other|^misc|^dosr|^aur\b/i.test(c.name)) ??
    ofKind[0]
  );
}

export function normalizeName(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

// ------------------------------------------------------------------ price memory

export interface PriceMemory {
  lastAmount: number;
  pct: number; // rounded % change vs last time (can be negative)
}

/** "Pichli dafa Rs 2,700 (+11 %)" when the same title was logged before with a different amount. */
export function priceMemory(
  title: string,
  amount: number,
  type: TransactionType,
  transactions: Transaction[],
  excludeId?: number
): PriceMemory | null {
  const key = normalizeName(title);
  if (!key || !(amount > 0)) return null;
  let best: Transaction | undefined;
  for (const tx of transactions) {
    if (tx.type !== type || tx.id === excludeId) continue;
    if (normalizeName(tx.title) !== key) continue;
    if (!best || tx.date > best.date || (tx.date === best.date && tx.createdAt > best.createdAt)) best = tx;
  }
  if (!best || best.amount === amount || !(best.amount > 0)) return null;
  return { lastAmount: best.amount, pct: Math.round(((amount - best.amount) / best.amount) * 100) };
}

// ------------------------------------------------------------------ dates

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Dec" (en/roman) or Urdu month name; falls back safely when Intl is missing. */
export function shortDate(date: string, lang: Lang): string {
  const d = parseLocalDate(date);
  if (lang === 'ur') {
    try {
      return new Intl.DateTimeFormat('ur-PK', { day: 'numeric', month: 'short', numberingSystem: 'latn' }).format(d);
    } catch {
      /* old browser without ur locale */
    }
  }
  return `${d.getDate()} ${MONTHS_EN[d.getMonth()]}`;
}

export type DateWord = 'today' | 'yesterday' | 'other';
export function dateWord(date: string, today: string): DateWord {
  if (date === today) return 'today';
  if (date === addDays(today, -1)) return 'yesterday';
  return 'other';
}

// ------------------------------------------------------------------ remembered defaults

const PREFS_KEY = 'hf:add:last';
export interface AddPrefs {
  type: AddMode;
  accountId?: number;
  toAccountId?: number;
  at: number;
}

export function readPrefs(): AddPrefs | null {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as AddPrefs;
    return p && typeof p === 'object' ? p : null;
  } catch {
    return null;
  }
}

export function writePrefs(p: Omit<AddPrefs, 'at'>): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ ...p, at: Date.now() }));
  } catch {
    /* private mode: ignore */
  }
}

// ------------------------------------------------------------------ misc

/** Text looks like a list ("chai 50\nsamosa 80"): 2+ non-empty lines. */
export function isMultiLine(text: string): boolean {
  return text.split(/\r?\n/).filter((l) => l.trim()).length >= 2;
}

/** Strip list bullets / numbering: "- chai 50", "• chai 50", "1. chai 50", "2) chai". */
export function cleanLine(line: string): string {
  return line.replace(/^\s*(?:[-*•·–]+|\d{1,3}[.)])\s+/, '').trim();
}
