// Places dictionary, note extraction and quantities. Full built-in category set, no history.
// d = day offset from TODAY (2026-12-19). n = exact note ('' = no note). Run as part of npm run test:voice.
import type { Category } from '../../lib/types';
import type { DraftEntry } from '../../lib/voice/types';
import { mergeBuiltIns, type CategoryTableLike } from '../../lib/default-categories.ts';
import { addDays } from '../../lib/date.ts';
import { parseVoice } from '../../lib/voice/parse.ts';
import { makeCtx, TODAY } from './fixture.ts';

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

interface X { a?: number | null; t?: string; c?: string; n?: string; d?: number; q?: number; u?: number }
const CASES: Array<[string, X[]]> = [];
const x = (s: string, ...e: X[]) => CASES.push([s, e]);
const REST = 'Food & Dining › Restaurant', FAST = 'Food & Dining › Fast food', CHAI = 'Tea & Snacks › Chai', SAMOSA = 'Tea & Snacks › Samosa & Pakora',
  MALL = 'Shopping', MOVIE = 'Entertainment › Movies', OUT = 'Entertainment › Outing', PETROL = 'Fuel › Petrol', HOSP = 'Health & Meds › Hospital',
  GROC = 'Groceries', DRINK = 'Tea & Snacks › Cold drinks & Juice';

// ---- the owner's example + note extraction
x('kal hum kolachi gaye the family ke saath wahan 5000 ka kharcha hua', { a: 5000, t: 'Kolachi', c: REST, n: 'family ke saath', d: -1 });
x('Kolachi 5000', { a: 5000, t: 'Kolachi', c: REST, n: '' });
x('Kolachi Do Darya 9000 family ke saath', { a: 9000, t: 'Kolachi Do Darya', c: REST, n: 'family ke saath' });
x('Do Darya mein dinner kiya 12000 office walon ke saath', { a: 12000, t: 'Do Darya', c: REST, n: 'dinner office walon ke saath' });
x('BBQ Tonight 8000 dosto ke saath birthday', { a: 8000, t: 'BBQ Tonight', c: REST, n: 'dosto ke saath birthday' });
x('Kababjees mein 3500 lage', { a: 3500, t: 'Kababjees', c: REST, n: '' });
x('Student Biryani se 700 ki biryani li', { a: 700, t: 'Student Biryani', c: REST, n: 'biryani' });
x('Javed Nihari 1200 nashta', { a: 1200, t: 'Javed Nihari', c: REST, n: 'nashta' });
x('Waheed Kabab 1500', { a: 1500, t: 'Waheed Kabab', c: REST });
x('Burns Road gaye 2000 ka khana khaya', { a: 2000, t: 'Burns Road', c: REST, n: 'khana' });
x('Boat Basin 1800', { a: 1800, t: 'Boat Basin', c: REST });
x('Port Grand 3000 with friends', { a: 3000, t: 'Port Grand', c: REST, n: 'with friends' });
x('Cafe Flo 6500 anniversary', { a: 6500, t: 'Café Flo', c: REST, n: 'anniversary' });
x("Xander's 4000", { a: 4000, t: "Xander's", c: REST });
x('Lal Qila 7000 buffet', { a: 7000, t: 'Lal Qila', c: REST, n: 'buffet' });
x('Usmania 2500', { a: 2500, t: 'Usmania', c: REST });
x('Ghousia nihari 900', { a: 900, t: 'Ghousia', c: REST });
x('Savour Foods 900', { a: 900, t: 'Savour Foods', c: REST });
x('Tooso 3000', { a: 3000, t: 'Tooso', c: REST });
x('Jade Cafe 2200', { a: 2200, t: 'Jade Café', c: REST });
x('Monal 9000 family ke saath', { a: 9000, t: 'Monal', c: REST, n: 'family ke saath' });
x('Butt Karahi 4000', { a: 4000, t: 'Butt Karahi', c: REST });
x('Haveli 6000', { a: 6000, t: 'Haveli', c: REST });
x('Andaaz 8000', { a: 8000, t: 'Andaaz', c: REST });
x('Salt n Pepper 3500', { a: 3500, t: "Salt'n Pepper", c: REST });
x('Bundu Khan 2500', { a: 2500, t: 'Bundu Khan', c: REST });
x('Gawalmandi 1500', { a: 1500, t: 'Gawalmandi', c: REST });
x('MM Alam 5000 dinner', { a: 5000, t: 'MM Alam', c: REST, n: 'dinner' });
x('Shinwari 4500 karahi', { a: 4500, t: 'Shinwari', c: REST, n: 'karahi' });
x('Cheezious 2400', { a: 2400, t: 'Cheezious', c: FAST });
x('Broadway Pizza 3200', { a: 3200, t: 'Broadway Pizza', c: FAST });
x('Ranchers 1900', { a: 1900, t: 'Ranchers', c: FAST });
x("Hardee's 1500", { a: 1500, t: "Hardee's", c: FAST });
x('OPTP 1100', { a: 1100, t: 'OPTP', c: FAST });
x('Johnny and Jugnu 1300', { a: 1300, t: 'Johnny & Jugnu', c: FAST });
x('Pizza Hut 2800 bachon ke saath', { a: 2800, t: 'Pizza Hut', c: FAST, n: 'bachon ke saath' });
x("Domino's 2000", { a: 2000, t: "Domino's", c: FAST });
x('KFC 1800 office walon ke saath lunch', { a: 1800, t: 'KFC', c: FAST, n: 'office walon ke saath lunch' });
x("McDonald's 1500", { a: 1500, t: "McDonald's", c: FAST });
x('Chaye Khana 900', { a: 900, t: 'Chaye Khana', c: CHAI });

// ---- malls, cinemas, outings
x('Dolmen Mall 6000 shopping', { a: 6000, t: 'Dolmen Mall', c: MALL });
x('Ocean Mall 4000', { a: 4000, t: 'Ocean Mall', c: MALL });
x('Lucky One 3000', { a: 3000, t: 'Lucky One', c: MALL });
x('Emporium 5500', { a: 5500, t: 'Emporium', c: MALL });
x('Packages Mall 2500', { a: 2500, t: 'Packages Mall', c: MALL });
x('Centaurus 7000', { a: 7000, t: 'Centaurus', c: MALL });
x('Giga Mall 3000', { a: 3000, t: 'Giga Mall', c: MALL });
x('Nueplex 2400 movie', { a: 2400, t: 'Nueplex', c: MOVIE, n: 'movie' });
x('Cinepax 1800', { a: 1800, t: 'Cinepax', c: MOVIE });
x('Sea View 1000 dosto ke saath', { a: 1000, t: 'Sea View', c: OUT, n: 'dosto ke saath' });
x('Clifton Beach 800', { a: 800, t: 'Clifton Beach', c: OUT });
x('Hawksbay 5000 picnic', { a: 5000, t: 'Hawksbay', c: OUT, n: 'picnic' });
x('Sindbad 2000 bachon ke saath', { a: 2000, t: 'Sindbad', c: OUT, n: 'bachon ke saath' });
x('Aladdin Park 3500', { a: 3500, t: 'Aladdin Park', c: OUT });
x('kal hum melma gaye the wahan 5000 ka kharcha hua', { a: 5000, t: 'Melma', c: OUT, d: -1, n: '' });
x('meelma 3000', { a: 3000, t: 'Melma', c: OUT });
x('mela 1500 family ke saath', { a: 1500, t: 'Mela', c: OUT, n: 'family ke saath' });
x('Expo 1200', { a: 1200, t: 'Expo', c: OUT });
x('carnival 2500', { a: 2500, t: 'Carnival', c: OUT });

// ---- petrol, hospitals, grocery chains
x('Shell se 3000 ka petrol', { a: 3000, t: 'Shell', c: PETROL, n: 'petrol' });
x('PSO 5000', { a: 5000, t: 'PSO', c: PETROL });
x('Total Parco 4000', { a: 4000, t: 'Total Parco', c: PETROL });
x('Attock pump 2000', { a: 2000, t: 'Attock', c: PETROL });
x('Byco 2500', { a: 2500, t: 'Byco', c: PETROL });
x('Hascol 3000', { a: 3000, t: 'Hascol', c: PETROL });
x('Go petrol 1500', { a: 1500, t: 'Go Petrol', c: PETROL });
x('Indus Hospital 2000', { a: 2000, t: 'Indus Hospital', c: HOSP });
x('Liaquat National 15000', { a: 15000, t: 'Liaquat National', c: HOSP });
x('Ziauddin 8000 ammi ke saath', { a: 8000, t: 'Ziauddin', c: HOSP, n: 'ammi ke saath' });
x('South City hospital 12000', { a: 12000, t: 'South City', c: HOSP });
x('Patel Hospital 6000', { a: 6000, t: 'Patel Hospital', c: HOSP });
x('Imtiaz 12000 ka ration', { a: 12000, t: 'Imtiaz', c: GROC, n: 'ration' });
x('Naheed 8000', { a: 8000, t: 'Naheed', c: GROC });
x('Chase Up 6500', { a: 6500, t: 'Chase Up', c: GROC });
x('Carrefour 9000', { a: 9000, t: 'Carrefour', c: GROC });
x('Metro store 15000', { a: 15000, t: 'Metro', c: GROC });
x('Al Fatah 4000', { a: 4000, t: 'Al-Fatah', c: GROC });
x('Bin Hashim 3000', { a: 3000, t: 'Bin Hashim', c: GROC });
x('Daraz 2500', { a: 2500, t: 'Daraz', c: 'Shopping › Online shopping' });
x('Foodpanda 1500', { a: 1500, t: 'Foodpanda', c: 'Food & Dining › Food delivery' });

// ---- notes without a place: who-with leaves the title alone
x('chai 200 dosto ke saath', { a: 200, t: 'Chai', c: CHAI, n: 'dosto ke saath' });
x('chai 200 with friends', { a: 200, t: 'Chai', c: CHAI, n: 'with friends' });
x('pizza 2500 family ke saath kal', { a: 2500, t: 'Pizza', n: 'family ke saath', d: -1 });

// ---- quantity
x('2 chai 100', { a: 100, t: '2× Chai', c: CHAI, q: 2 });
x('do chai 120', { a: 120, t: '2× Chai', c: CHAI, q: 2 });
x('do chai 50 50 ki', { a: 100, t: '2× Chai', c: CHAI, q: 2, u: 50 });
x('2 chai 50 wali', { a: 100, t: '2× Chai', c: CHAI, q: 2, u: 50 });
x('teen samose 30 ke hisaab se', { a: 90, t: '3× Samose', c: SAMOSA, q: 3, u: 30 });
x('teen samose 90', { a: 90, t: '3× Samose', c: SAMOSA, q: 3 });
x('4 samose 25 each', { a: 100, t: '4× Samose', q: 4, u: 25 });
x('char chai pachas pachas ki', { a: 200, t: '4× Chai', q: 4, u: 50 });
x('two teas 300', { a: 300, q: 2 });
x('2 cold drinks 100 rupay wali', { a: 200, c: DRINK, q: 2, u: 100 });
x('ek chai 50', { a: 50, t: 'Chai', c: CHAI });
x('do chai aur teen samose 150', { a: 150 });
x('do chai 100 aur teen samose 90', { a: 100, t: '2× Chai', q: 2 }, { a: 90, t: '3× Samose', q: 3 });
x('do burger 600 600 ke KFC se', { a: 1200, t: '2× KFC', c: FAST, q: 2, u: 600 });
x('2 kilo aata 300', { a: 300, t: 'Aata 2 kilo' });
x('do chai 50 ki', { a: 50, t: '2× Chai', q: 2 });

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
      if (w.c && label(e.categoryId) !== w.c) errs.push(`${p}cat ${label(e.categoryId)} != ${w.c}`);
      if (w.n !== undefined && (e.note ?? '') !== w.n) errs.push(`${p}note "${e.note ?? ''}" != "${w.n}"`);
      if (w.d !== undefined && e.date !== addDays(TODAY, w.d)) errs.push(`${p}date ${e.date}`);
      if (w.q !== undefined && e.quantity !== w.q) errs.push(`${p}qty ${e.quantity} != ${w.q}`);
      if (w.u !== undefined && e.unitPrice !== w.u) errs.push(`${p}unit ${e.unitPrice} != ${w.u}`);
    });
  } catch (err) {
    errs.push(`THREW ${(err as Error).stack}`);
  }
  if (errs.length) fails.push(`FAIL  ${JSON.stringify(s)}\n      ${errs.join('\n      ')}`);
  else pass++;
}
for (const f of fails) console.log(f);
console.log(`places + notes + quantity: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
