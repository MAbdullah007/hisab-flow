// Price / amount talk: "kimat", "rate", "total", "itne ka tha", fillers. Price words must never reach the title.
// c = category prefix. ty = type (default expense). Run as part of npm run test:voice.
import type { Category } from '../../lib/types';
import type { DraftEntry } from '../../lib/voice/types';
import { mergeBuiltIns, type CategoryTableLike } from '../../lib/default-categories.ts';
import { parseVoice } from '../../lib/voice/parse.ts';
import { makeCtx } from './fixture.ts';

const rows: Category[] = [];
const table: CategoryTableLike = {
  async toArray() { return rows.map((r) => ({ ...r })); },
  async update(id, ch) { const r = rows.find((x) => x.id === id); if (r) Object.assign(r, ch); return r ? 1 : 0; },
  async bulkAdd(items) { return items.map((it) => { const id = rows.length + 1; rows.push({ ...it, id }); return id; }); },
};
await mergeBuiltIns(table);
const ctx = makeCtx({ categories: rows, transactions: [] });
const label = (id?: number) => {
  const c = rows.find((x) => x.id === id);
  if (!c) return 'NONE';
  const p = c.parentId != null ? rows.find((x) => x.id === c.parentId) : undefined;
  return p ? `${p.name} › ${c.name}` : c.name;
};


interface X { a?: number | null; t?: string; c?: string; ty?: 'expense' | 'income'; q?: number }
const CASES: Array<[string, X[]]> = [];
const x = (s: string, ...e: X[]) => CASES.push([s, e]);
const CHAI = 'Tea & Snacks', PETROL = 'Fuel', GROC = 'Groceries', BILLS = 'Bills & Utilities', FOOD = 'Food & Dining';
// words that must never appear in a title
const PRICE_WORD = /\b(kimat|keemat|qeemat|qimat|kimath|price|rate|cost|total|amount|raqam|itna|itni|itne|utna|utni|takreeban|taqreeban|lagbhag|approx|about|sirf|bas|yaar|bhai|acha|haan|matlab|tha|thi|the|hua|hui|hue|lage|laga|lagi|lagay|paise|paisay|pese|rupay|rupees|kharcha|kharch)\b/i;

// ---- the owner's bug and kimat spellings
x('chai, chai ki kimat itni thi 50', { a: 50, t: 'Chai', c: CHAI });
x('chai ki kimat 50 thi', { a: 50, t: 'Chai', c: CHAI });
x('chai ki keemat 50 thi', { a: 50, t: 'Chai', c: CHAI });
x('chai ki qeemat 60', { a: 60, t: 'Chai', c: CHAI });
x('chai ki qimat 70 thi', { a: 70, t: 'Chai', c: CHAI });
x('chai ki kimath 80', { a: 80, t: 'Chai', c: CHAI });
x('kimat chai ki 50', { a: 50, t: 'Chai', c: CHAI });
x('50 kimat thi chai ki', { a: 50, t: 'Chai', c: CHAI });
x('is ki qeemat 300', { a: 300 });
x('iski kimat 450 thi', { a: 450 });
x('doodh ki qeemat 220', { a: 220, t: 'Doodh', c: GROC });
x('samose ki keemat 120 thi', { a: 120, t: 'Samose' });
x('biryani ki kimat 650 thi', { a: 650, t: 'Biryani' });
x('aata ki qeemat 1800 thi', { a: 1800, t: 'Aata', c: GROC });
// ---- rate / price / cost / total / amount
x('petrol ka rate 280 tha 3000 ka dalwaya', { a: 3000, t: 'Petrol', c: PETROL });
x('petrol rate 280 3000 ka dalwaya', { a: 3000, t: 'Petrol', c: PETROL });
x('3000 ka petrol dalwaya rate 280 tha', { a: 3000, t: 'Petrol', c: PETROL });
x('price 999 earbuds', { a: 999, t: 'Earbuds' });
x('earbuds price 999', { a: 999, t: 'Earbuds' });
x('earbuds ki price 999 thi', { a: 999, t: 'Earbuds' });
x('sabzi ka total 450 hua', { a: 450, t: 'Sabzi', c: GROC });
x('total 450 sabzi', { a: 450, t: 'Sabzi', c: GROC });
x('sabzi total amount 450', { a: 450, t: 'Sabzi', c: GROC });
x('doodh ka amount 200', { a: 200, t: 'Doodh', c: GROC });
x('chai ki cost 50 thi', { a: 50, t: 'Chai', c: CHAI });
x('the cost of tea was 50', { a: 50, t: 'Tea', c: CHAI });
x('tea cost 50', { a: 50, t: 'Tea', c: CHAI });
x('tea price was 60', { a: 60, t: 'Tea', c: CHAI });
x('the price of petrol was 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('petrol total 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('grocery total came to 4500', { a: 4500 });
x('the total amount for groceries was 4500', { a: 4500 });
x('sabzi ki raqam 300', { a: 300, t: 'Sabzi', c: GROC });
// ---- "aaya" = came for a price (expense, not income)
x('doodh 200 ka aaya', { a: 200, t: 'Doodh', c: GROC });
x('doodh 200 ka aya', { a: 200, t: 'Doodh', c: GROC });
x('200 ka doodh aaya', { a: 200, t: 'Doodh', c: GROC });
x('chai 50 ki aayi', { a: 50, t: 'Chai', c: CHAI });
x('samose 100 ke aaye', { a: 100, t: 'Samose' });
x('bill aaya 8000 bijli ka', { a: 8000, c: BILLS });
x('bijli ka bill 8000 aaya', { a: 8000, t: 'Bijli', c: BILLS });
x('bijli ka bill 8000', { a: 8000, t: 'Bijli', c: BILLS });
x('gas ka bill aaya 2500', { a: 2500, c: BILLS });
x('chai ka bill 300', { a: 300, t: 'Chai', c: CHAI });
x('khane ka bill 2500 aaya', { a: 2500, c: FOOD });
x('salary aayi 80000', { a: 80000, ty: 'income' });
x('Ali se 5000 aaye', { a: 5000, ty: 'income' });
// ---- itna / utna / itne ka tha
x('itne ka tha 500 sabzi', { a: 500, t: 'Sabzi', c: GROC });
x('sabzi itne ki thi 500', { a: 500, t: 'Sabzi', c: GROC });
x('chai itni ki thi 50', { a: 50, t: 'Chai', c: CHAI });
x('utne ka hi tha petrol 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('petrol itne ka dalwaya 3000', { a: 3000, t: 'Petrol', c: PETROL });
// ---- approx words
x('takreeban 300 ka khana', { a: 300, t: 'Khana', c: FOOD });
x('taqreeban 300 ka khana', { a: 300, t: 'Khana', c: FOOD });
x('khana lagbhag 300 ka', { a: 300, t: 'Khana', c: FOOD });
x('about 300 for lunch', { a: 300 });
x('approx 3000 petrol', { a: 3000, t: 'Petrol', c: PETROL });
x('petrol around 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('chai sirf 50 ki', { a: 50, t: 'Chai', c: CHAI });
x('bas 50 ki chai', { a: 50, t: 'Chai', c: CHAI });
x('chai just 50', { a: 50, t: 'Chai', c: CHAI });
// ---- fillers: yaar / bhai / acha / haan / matlab
x('yaar chai 50', { a: 50, t: 'Chai', c: CHAI });
x('yaar bhai acha matlab chai 50', { a: 50, t: 'Chai', c: CHAI });
x('haan chai 50 thi yaar', { a: 50, t: 'Chai', c: CHAI });
x('acha suno chai ki kimat 50 thi', { a: 50, t: 'Chai', c: CHAI });
x('matlab petrol 3000 ka', { a: 3000, t: 'Petrol', c: PETROL });
x('chai yaar 50 ki thi bas', { a: 50, t: 'Chai', c: CHAI });
// ---- paise / rupay / kharcha
x('chai ke paise 50', { a: 50, t: 'Chai', c: CHAI });
x('chai ke paisay 50 lage', { a: 50, t: 'Chai', c: CHAI });
x('chai pe 50 rupay lage', { a: 50, t: 'Chai', c: CHAI });
x('chai ka kharcha 50', { a: 50, t: 'Chai', c: CHAI });
x('petrol ka kharch 3000 hua', { a: 3000, t: 'Petrol', c: PETROL });
x('sabzi pe 400 ka kharcha hua', { a: 400, t: 'Sabzi', c: GROC });
x('50 rupees for tea', { a: 50, t: 'Tea', c: CHAI });
// ---- several entries with price talk
x('chai ki kimat 50 aur samose ki 100', { a: 50, t: 'Chai' }, { a: 100, t: 'Samose' });
x('petrol ka rate 280 tha 3000 ka dalwaya aur chai 50', { a: 3000, t: 'Petrol' }, { a: 50, t: 'Chai' });
x('doodh 200 ka aaya, sabzi ka total 450', { a: 200, t: 'Doodh' }, { a: 450, t: 'Sabzi' });
x('chai 50 samosa ki qeemat 30', { a: 50, t: 'Chai' }, { a: 30, t: 'Samosa' });
// ---- Urdu script
x('چائے کی قیمت 50 تھی', { a: 50, t: 'Chai', c: CHAI });
x('چائے 50 کی تھی', { a: 50, t: 'Chai', c: CHAI });
x('پیٹرول کا ریٹ 280 تھا 3000 کا ڈلوایا', { a: 3000, t: 'Petrol', c: PETROL });
x('دودھ 200 کا آیا', { a: 200, t: 'Doodh', c: GROC });
x('سبزی کا ٹوٹل 450 ہوا', { a: 450, t: 'Sabzi', c: GROC });
x('یار چائے 50', { a: 50, t: 'Chai', c: CHAI });
x('تقریباً 300 کا کھانا', { a: 300, c: FOOD });
x('صرف 50 کی چائے', { a: 50, t: 'Chai', c: CHAI });
x('اتنے کا تھا 500 سبزی', { a: 500, t: 'Sabzi', c: GROC });
// ---- Devanagari (Hindi-keyboard transcripts)
x('चाय की कीमत 50 थी', { a: 50, t: 'Chai', c: CHAI });
x('चाय की क़ीमत 60', { a: 60, t: 'Chai', c: CHAI });
x('पेट्रोल का रेट 280 था 3000 का डलवाया', { a: 3000, t: 'Petrol', c: PETROL });
x('दूध 200 का आया', { a: 200, t: 'Doodh', c: GROC });
x('सब्जी का टोटल 450 हुआ', { a: 450, t: 'Sabzi', c: GROC });
x('यार चाय 50', { a: 50, t: 'Chai', c: CHAI });
x('लगभग 300 का खाना', { a: 300, c: FOOD });
x('बिजली का बिल 8000', { a: 8000, c: BILLS });
// ---- item words that look like fillers stay
x('computer 30000', { a: 30000, t: 'Computer' });
x('ghar ka rent 20000', { a: 20000 });
x('bus ka kiraya 100', { a: 100 });
x('gift 2000', { a: 2000, t: 'Gift' });

let pass = 0;
const fails: string[] = [];
for (const [s, want] of CASES) {
  const errs: string[] = [];
  try {
    const i = parseVoice(s, ctx).intents[0];
    const got: DraftEntry[] = i?.kind === 'add' ? i.entries : [];
    if (i?.kind !== 'add') errs.push(`kind ${i?.kind}`);
    else if (got.length !== want.length) errs.push(`entries ${got.length} != ${want.length}: ${got.map((e) => `${e.title} ${e.amount}`).join(' | ')}`);
    want.forEach((w, k) => {
      const e = got[k];
      if (!e) return;
      const p = want.length > 1 ? `#${k + 1} ` : '';
      if (w.a !== undefined && e.amount !== w.a) errs.push(`${p}amount ${e.amount} != ${w.a}`);
      if (w.t && e.title !== w.t) errs.push(`${p}title "${e.title}" != "${w.t}"`);
      if (PRICE_WORD.test(e.title)) errs.push(`${p}price word in title "${e.title}"`);
      if (w.c && !label(e.categoryId).startsWith(w.c)) errs.push(`${p}cat ${label(e.categoryId)} != ${w.c}`);
      if (e.type !== (w.ty ?? 'expense')) errs.push(`${p}type ${e.type}`);
      if (w.q !== undefined && e.quantity !== w.q) errs.push(`${p}qty ${e.quantity} != ${w.q}`);
    });
  } catch (err) {
    errs.push(`THREW ${(err as Error).stack}`);
  }
  if (errs.length) fails.push(`FAIL  ${JSON.stringify(s)}\n      ${errs.join('\n      ')}`);
  else pass++;
}
for (const f of fails) console.log(f);
console.log(`price talk: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
