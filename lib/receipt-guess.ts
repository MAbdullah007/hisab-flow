// Guess the category and date of a receipt / bank message from its text. Runs on the phone.
import { exactLookup } from './voice/lexicon';

/** Default category name (e.g. "Groceries") from the strongest lexicon words in the text, or undefined. */
export function guessCategoryName(text: string, kind: 'expense' | 'income' = 'expense'): string | undefined {
  const words = text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 400);
  const score = new Map<string, number>();
  const add = (term: string, bonus = 0) => {
    const e = exactLookup(term);
    if (e && e.kind === kind && e.cat !== 'Other Expense' && e.cat !== 'Other Income') score.set(e.cat, (score.get(e.cat) ?? 0) + e.w + bonus);
  };
  for (let i = 0; i < words.length; i++) {
    if (words[i].length >= 3 && !/^\d+$/.test(words[i])) add(words[i]);
    if (i + 1 < words.length) add(words[i] + '_' + words[i + 1], 1);
  }
  let best: string | undefined, top = 1;
  for (const [cat, n] of score) if (n > top) { best = cat; top = n; }
  return best;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** First plausible date (day first, as on Pakistani receipts) between a year ago and today, as YYYY-MM-DD. */
export function guessDate(text: string, today: string): string | undefined {
  const t = text.toLowerCase();
  const found: Array<[number, number, number]> = [];
  for (const m of t.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) found.push([+m[1], +m[2], +m[3]]);
  for (const m of t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) found.push([+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]]);
  for (const m of t.matchAll(/\b(\d{1,2})[\s-]*([a-z]{3})[a-z]*[\s,-]*(\d{2,4})\b/g)) {
    const mo = MONTHS.indexOf(m[2]);
    if (mo >= 0) found.push([+m[3] < 100 ? 2000 + +m[3] : +m[3], mo + 1, +m[1]]);
  }
  const min = String(+today.slice(0, 4) - 1) + today.slice(4);
  for (const [y, mo, d] of found) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const real = new Date(y, mo - 1, d);
    if (real.getMonth() !== mo - 1) continue;
    if (iso <= today && iso >= min) return iso;
  }
  return undefined;
}
