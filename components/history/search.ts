// History search: words match title / note / category / account; numbers match amounts.
// Supports "petrol >2000", "<500", ">=1000", "=250", "1000-5000", "2k", "1.5 lakh" style shortcuts.

import type { Transaction } from '@/lib/types';

export interface ParsedQuery {
  words: string[];
  min?: number; // inclusive
  max?: number; // inclusive
  exact?: number[]; // plain numbers: amount equals OR text contains
}

function num(raw: string, suffix?: string): number {
  const n = Number(raw.replace(/,/g, ''));
  const s = (suffix || '').toLowerCase();
  if (s === 'k') return n * 1000;
  if (s === 'l' || s === 'lakh' || s === 'lac') return n * 100000;
  return n;
}

export function parseQuery(q: string): ParsedQuery {
  const out: ParsedQuery = { words: [] };
  const tokens = q
    .toLowerCase()
    .replace(/(>=|<=|>|<|=)\s+/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'rs' || tok === 'rs.' || tok === 'pkr') continue;
    let m = tok.match(/^(>=|<=|>|<|=)(?:rs\.?)?(\d[\d,]*(?:\.\d+)?)(k|l|lakh|lac)?$/);
    if (m) {
      const v = num(m[2], m[3]);
      if (m[1] === '>') out.min = Math.max(out.min ?? -Infinity, v + 0.0001);
      else if (m[1] === '>=') out.min = Math.max(out.min ?? -Infinity, v);
      else if (m[1] === '<') out.max = Math.min(out.max ?? Infinity, v - 0.0001);
      else if (m[1] === '<=') out.max = Math.min(out.max ?? Infinity, v);
      else (out.exact ??= []).push(v);
      continue;
    }
    m = tok.match(/^(\d[\d,]*)(k)?-(\d[\d,]*)(k)?$/);
    if (m) {
      out.min = num(m[1], m[2]);
      out.max = num(m[3], m[4]);
      continue;
    }
    m = tok.match(/^(\d[\d,]*(?:\.\d+)?)(k|l|lakh|lac)?$/);
    if (m) {
      // "1.5 lakh" written as two tokens
      const next = tokens[i + 1];
      if (!m[2] && (next === 'lakh' || next === 'lac' || next === 'k')) {
        (out.exact ??= []).push(num(m[1], next));
        i++;
      } else (out.exact ??= []).push(num(m[1], m[2]));
      continue;
    }
    out.words.push(tok);
  }
  return out;
}

export function isEmptyQuery(p: ParsedQuery): boolean {
  return !p.words.length && p.min == null && p.max == null && !p.exact?.length;
}

export function matchesQuery(tx: Transaction, p: ParsedQuery, haystack: () => string): boolean {
  if (p.min != null && tx.amount < p.min) return false;
  if (p.max != null && tx.amount > p.max) return false;
  if (p.exact?.length || p.words.length) {
    const hay = haystack();
    if (p.exact?.length) {
      for (const e of p.exact) if (tx.amount !== e && !hay.includes(String(e))) return false;
    }
    for (const w of p.words) if (!hay.includes(w)) return false;
  }
  return true;
}
