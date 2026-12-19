// Category + bulk-move voice commands (PURE, no writes):
//   "nayi category banao Biryani food mein", "add category Gym", "Biryani category hata do",
//   "Biryani ka naam badal ke Khana rakh do", "chai ki entries Tea se Food mein shift karo".
import type { Category, Transaction } from '../types';
import type { DraftEntry, VoiceContext, VoiceIntent } from './types';
import { defaultIcon } from './lexicon.ts';
import { titleTokens } from './learn.ts';
import { categoryByName, isRoot, lexWord } from './match.ts';
import { capitalize, phoneticKey, wordSet } from './normalize.ts';

export interface CmdInput {
  t: string[]; // canon tokens
  raw: string[]; // original tokens (for names)
  hasAmount: boolean;
  dateAt: (i: number) => string | null; // date of a date span covering token i
  accountAt: (i: number) => boolean;
  isFiller: (w: string) => boolean;
  ctx: VoiceContext;
}

export const CAT_WORDS = wordSet('category categry catagory kategory categori categories catagories categorys qism zumra');
const CREATE = wordSet('banao bana banado banadein banadijiye banaye banaen banana create make new add naya nayi nai');
const DELETE = wordSet('hatao hata hatado hatana hatain hataein hatadein delete remove mitao mita mitado mitadein khatam erase deleted dlt nikalo');
const NAME = wordSet('naam name nam');
const RENAME_VERB = wordSet('badal badlo badaldo badal_ke change rename rakh rakho rakhdo rakhdein kar karo kardo karden kardein to');
const MOVE_VERB = wordSet('put daal dal daalo dalo daaldo daldo shift move moved bhej bhejo kar karo kardo rakh rakho transfer');
const PLURAL = wordSet('sab saari saare sare sari tamam all entries transactions records every');
const SINGLE_REF = wordSet('last pichli aakhri akhri latest previous');
const GLUE = wordSet('ka ki ke ko se mein do de dein den di diya karo kar kardo krdo wali wala wale the a an of to in into under inside andar please plz zara yaar bhi ek one my meri mera mere apni apna for');
const INCOME_HINT = wordSet('income aamdani amdani kamai earning');

const nameOf = (raw: string[]) => raw.map((w) => w.toLowerCase()).map((w, i) => (i === 0 ? capitalize(w) : w)).join(' ');

function findCat(words: string[], cats: Category[]): Category | undefined {
  if (!words.length) return undefined;
  return categoryByName(words, null, cats, { subs: true });
}

/** Longest run (2 or 1 words) ending right before `end` (or starting at `start`) that names a category. */
function catBefore(t: string[], end: number, cats: Category[], ok: (k: number) => boolean): { cat: Category; from: number } | null {
  for (const len of [3, 2, 1]) {
    const from = end - len;
    if (from < 0) continue;
    const idx = Array.from({ length: len }, (_, j) => from + j);
    if (!idx.every(ok)) continue;
    const c = findCat(idx.map((k) => t[k]), cats);
    if (c) return { cat: c, from };
  }
  return null;
}
function catAfter(t: string[], start: number, cats: Category[], ok: (k: number) => boolean): { cat: Category; to: number } | null {
  for (const len of [3, 2, 1]) {
    const idx = Array.from({ length: len }, (_, j) => start + j);
    if (idx[len - 1] >= t.length || !idx.every(ok)) continue;
    const c = findCat(idx.map((k) => t[k]), cats);
    if (c) return { cat: c, to: start + len };
  }
  return null;
}

const visible = (cats: Category[]) => cats.filter((c) => !c.hidden);

// ---------------------------------------------------------------- create / delete / rename

function parseRename(x: CmdInput): VoiceIntent | null {
  const { t, raw, ctx } = x;
  const cats = visible(ctx.categories);
  const ni = t.findIndex((w) => NAME.has(w));
  const ri = t.indexOf('rename');
  if (ni < 0 && ri < 0) return null;
  let fromIdx: number[] = [];
  let toIdx: number[] = [];
  const toPos = t.indexOf('to', Math.max(ni, ri) + 1);
  if (ri >= 0 && toPos > ri) {
    // "rename (category) Biryani to Khana"
    fromIdx = range(ri + 1, toPos);
    toIdx = range(toPos + 1, t.length);
  } else if (ni >= 0) {
    // "Biryani (category) ka naam badal ke Khana rakh do", "change name of Biryani category to Khana"
    if (!t.slice(ni + 1).some((w) => RENAME_VERB.has(w)) && ri < 0) return null;
    const ofPos = t[ni + 1] === 'of' ? ni + 1 : -1;
    if (ofPos > 0) {
      const tp = t.indexOf('to', ofPos);
      fromIdx = range(ofPos + 1, tp > 0 ? tp : t.length);
      toIdx = tp > 0 ? range(tp + 1, t.length) : [];
    } else {
      fromIdx = range(0, ni);
      toIdx = range(ni + 1, t.length);
    }
  }
  const strip = (idx: number[]) => idx.filter((k) => !CAT_WORDS.has(t[k]) && !GLUE.has(t[k]) && !RENAME_VERB.has(t[k]) && !NAME.has(t[k]) && !x.isFiller(t[k]) && t[k] !== 'rename' && t[k] !== ',');
  const f = strip(fromIdx);
  const to = strip(toIdx);
  if (!f.length || !to.length) return null;
  const cat = findCat(f.map((k) => t[k]), cats);
  if (!cat && !fromIdx.some((k) => CAT_WORDS.has(t[k]))) return null; // "chai ka naam ..." is an entry edit
  const toName = nameOf(to.map((k) => raw[k]));
  return {
    kind: 'cat-rename',
    categoryId: cat?.id ?? null,
    from: cat?.name ?? nameOf(f.map((k) => raw[k])),
    to: toName,
    description: cat ? `Category "${cat.name}" -> "${toName}"` : `"${nameOf(f.map((k) => raw[k]))}" category nahi mili`,
  };
}

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}

function parseCatDelete(x: CmdInput): VoiceIntent | null {
  const { t, raw, ctx } = x;
  if (!t.some((w) => DELETE.has(w)) || !t.some((w) => CAT_WORDS.has(w))) return null;
  const idx = range(0, t.length).filter((k) => !CAT_WORDS.has(t[k]) && !DELETE.has(t[k]) && !GLUE.has(t[k]) && !x.isFiller(t[k]) && t[k] !== ',' && t[k] !== 'wali');
  if (!idx.length) return null;
  const cat = findCat(idx.map((k) => t[k]), visible(ctx.categories));
  const name = cat?.name ?? nameOf(idx.map((k) => raw[k]));
  const kids = cat ? ctx.categories.filter((c) => c.parentId === cat.id).map((c) => c.id) : [];
  const txCount = cat ? ctx.transactions.filter((tx) => tx.categoryId === cat.id || kids.includes(tx.categoryId)).length : 0;
  return {
    kind: 'cat-delete',
    categoryId: cat?.id ?? null,
    name,
    builtIn: !!cat?.key,
    txCount,
    description: cat ? `Category "${name}" ${cat.key ? 'chhupa di jayegi' : 'delete'}` : `"${name}" category nahi mili`,
  };
}

function parseCatCreate(x: CmdInput): VoiceIntent | null {
  const { t, raw, ctx } = x;
  if (!t.some((w) => CAT_WORDS.has(w)) || !t.some((w) => CREATE.has(w))) return null;
  const cats = visible(ctx.categories);
  const used = new Set<number>();
  let parent: Category | undefined;
  const free = (k: number) => !CAT_WORDS.has(t[k]) && !CREATE.has(t[k]) && !GLUE.has(t[k]);
  // parent: "food mein", "food ke andar", "under food", "in food"
  for (let i = 0; i < t.length && !parent; i++) {
    const w = t[i];
    if (w === 'mein' || w === 'andar') {
      let end = i;
      if (w === 'andar' && t[i - 1] === 'ke') end = i - 1;
      const hit = catBefore(t, end, cats, free);
      if (hit && isRoot(hit.cat, ctx.categories)) {
        parent = hit.cat;
        for (let k = hit.from; k <= i; k++) used.add(k);
      }
    } else if (w === 'under' || w === 'inside' || (w === 'in' && i > 0)) {
      const hit = catAfter(t, i + 1, cats, free);
      if (hit && isRoot(hit.cat, ctx.categories)) {
        parent = hit.cat;
        for (let k = i; k < hit.to; k++) used.add(k);
      }
    }
  }
  const idx = range(0, t.length).filter((k) => !used.has(k) && free(k) && !x.isFiller(t[k]) && t[k] !== ',' && !INCOME_HINT.has(t[k]) && !/^(the|for|called|named|naam|name)$/.test(t[k]));
  if (!idx.length) return null;
  const name = nameOf(idx.map((k) => raw[k]));
  const type: 'expense' | 'income' = parent?.type ?? (t.some((w) => INCOME_HINT.has(w)) ? 'income' : 'expense');
  const lower = name.toLowerCase();
  const existing = ctx.categories.find((c) => !c.hidden && c.type === type && c.name.toLowerCase() === lower && (parent ? c.parentId === parent.id : true));
  const lex = idx.map((k) => lexWord(t[k])).find((e) => e && e.kind === type);
  return {
    kind: 'cat-create',
    name,
    type,
    icon: parent?.icon ?? (lex ? defaultIcon(lex.cat) : type === 'income' ? 'Coins' : 'Tag'),
    ...(parent?.id != null ? { parentId: parent.id } : {}),
    ...(existing?.id != null ? { existingId: existing.id } : {}),
    description: existing ? `"${name}" pehle se hai` : `Nayi category "${name}"${parent ? ` (${parent.name} mein)` : ''}`,
  };
}

// ---------------------------------------------------------------- move entries

function monthOf(today: string, delta: number): string {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseMove(x: CmdInput): VoiceIntent | null {
  const { t, ctx } = x;
  if (!t.some((w) => MOVE_VERB.has(w))) return null;
  const cats = visible(ctx.categories);
  const used = new Set<number>();
  const ok = (k: number) => !used.has(k) && !GLUE.has(t[k]) && !CAT_WORDS.has(t[k]) && !MOVE_VERB.has(t[k]) && !PLURAL.has(t[k]) && !x.accountAt(k) && x.dateAt(k) == null;
  // target: last "X mein" / "to X" / "into X" naming a category
  let target: Category | undefined;
  for (let i = t.length - 1; i >= 0 && !target; i--) {
    if (t[i] === 'mein') {
      const hit = catBefore(t, i, cats, ok);
      if (hit) { target = hit.cat; for (let k = hit.from; k <= i; k++) used.add(k); }
    } else if ((t[i] === 'to' || t[i] === 'into' || t[i] === 'in') && i > 0) {
      const hit = catAfter(t, i + 1, cats, ok);
      if (hit) { target = hit.cat; for (let k = i; k < hit.to; k++) used.add(k); }
    }
  }
  if (!target) return null;
  // source category: "Tea se", "from Tea"
  let from: Category | undefined;
  for (let i = 0; i < t.length && !from; i++) {
    if (t[i] === 'se' && !used.has(i)) {
      const hit = catBefore(t, i, cats, ok);
      if (hit) { from = hit.cat; for (let k = hit.from; k <= i; k++) used.add(k); }
    } else if (t[i] === 'from') {
      const hit = catAfter(t, i + 1, cats, ok);
      if (hit) { from = hit.cat; for (let k = i; k < hit.to; k++) used.add(k); }
    }
  }
  // period / date
  let month: string | undefined;
  let date: string | undefined;
  for (let i = 0; i < t.length; i++) {
    const nx = t[i + 1] ?? '';
    if ((nx === 'mahina' || nx === 'month') && (t[i] === 'is' || t[i] === 'this' || t[i] === 'iss')) { month = monthOf(ctx.today, 0); used.add(i); used.add(i + 1); }
    if ((nx === 'mahina' || nx === 'month') && (t[i] === 'pichle' || t[i] === 'last')) { month = monthOf(ctx.today, -1); used.add(i); used.add(i + 1); }
  }
  if (!month) for (let i = 0; i < t.length; i++) { const d = x.dateAt(i); if (d) { date = d; break; } }
  const words = range(0, t.length)
    .filter((k) => ok(k) && !x.isFiller(t[k]) && !SINGLE_REF.has(t[k]) && t[k] !== ',' && t[k] !== 'entry' && t[k] !== 'transaction' && !(month && (t[k] === 'mahina' || t[k] === 'month')))
    .map((k) => t[k]);
  const plural = t.some((w) => PLURAL.has(w)) || !!from || !!month;
  if (!words.length && !from && !month && !date) return null;
  if (!plural && (t.includes('entry') || t.includes('transaction') || (!date && t.some((w) => SINGLE_REF.has(w))))) return null; // one entry -> edit
  const keys = words.map((w) => (w.length >= 3 ? phoneticKey(w) : ''));
  const kidsOf = (c: Category) => new Set([c.id, ...ctx.categories.filter((k) => k.parentId === c.id).map((k) => k.id)]);
  const fromIds = from ? kidsOf(from) : null;
  const wordCat = words.length ? categoryByName(words, null, cats) : undefined;
  const wordCatIds = wordCat ? kidsOf(wordCat) : null;
  const targetIds = kidsOf(target);
  const base = (tx: Transaction) => {
    if (tx.type === 'transfer' || targetIds.has(tx.categoryId) || tx.type !== target!.type) return false;
    if (month && !tx.date.startsWith(month)) return false;
    if (date && tx.date !== date) return false;
    if (fromIds && !fromIds.has(tx.categoryId)) return false;
    return true;
  };
  const byTitle = (tx: Transaction) => {
    const tw = titleTokens(tx);
    return words.every((w, n) => tw.includes(w) || (keys[n] !== '' && tw.some((y) => y.length >= 3 && y[0] === w[0] && phoneticKey(y) === keys[n])));
  };
  const sorted = [...ctx.transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt ?? 0) - (a.createdAt ?? 0)));
  const pool = sorted.filter(base);
  // the words are an item title ("chai") first; only when no title matches do they name a category ("food wali")
  let hits = !words.length ? pool : pool.filter(byTitle);
  if (!hits.length && wordCatIds) hits = pool.filter((tx) => wordCatIds.has(tx.categoryId));
  if (!plural && !date) hits = hits.slice(0, 1);
  const txIds = hits.map((h) => h.id).filter((id): id is number => id != null);
  const what = [words.join(' '), from ? `${from.name} se` : '', month ? (month === monthOf(ctx.today, 0) ? 'is mahine' : 'pichle mahine') : date ?? ''].filter(Boolean).join(', ');
  const toName = target.name;
  const intent: VoiceIntent = {
    kind: 'move',
    txIds,
    toCategoryId: target.id,
    toName,
    description: txIds.length ? `${txIds.length} ${txIds.length === 1 ? 'entry' : 'entries'} (${what}) -> ${toName}` : `"${what}" wali entries nahi mili`,
  };
  return intent;
}

/** Category / move commands. Only when no amount was said (an amount means a money entry). */
export function parseCommand(x: CmdInput): VoiceIntent | null {
  if (x.hasAmount) return null;
  const t = x.t;
  const hasCat = t.some((w) => CAT_WORDS.has(w));
  const entryRef = t.some((w) => w === 'entry' || w === 'entries' || w === 'transaction' || w === 'transactions');
  if (!entryRef) {
    const rn = parseRename(x);
    if (rn) return rn;
  }
  if (hasCat && !entryRef) {
    const del = parseCatDelete(x);
    if (del) return del;
    const cr = parseCatCreate(x);
    if (cr) return cr;
  }
  return parseMove(x);
}

export type NewCat = DraftEntry['newCategory'];
