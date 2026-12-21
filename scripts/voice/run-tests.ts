// Run: npm run test:voice   (plain Node 24 type stripping, no build step)
import { addDays } from '../../lib/date.ts';
import type { Transaction } from '../../lib/types';
import type { DraftEntry, VoiceIntent } from '../../lib/voice/types';
import { parseVoice } from '../../lib/voice/parse.ts';
import { lexiconSize } from '../../lib/voice/lexicon.ts';
import { cases, type Case, type E } from './cases.ts';
import { accounts, categories, makeCtx, TODAY } from './fixture.ts';

const ctx = makeCtx();
for (const [phrase, direction, amount] of [
  ['gave Ahmed 5000 udhaar','lent',5000],
  ['Ahmed ko 5000 udhaar diye','lent',5000],
  ['Ahmed ko 5000 udhaar, number 03001234567','lent',5000],
  ['Ahmed se 2000 udhaar liye','borrowed',2000],
  ['took 5000 loan from Ahmed','borrowed',5000],
] as const) {
  const [result] = parseVoice(phrase,ctx).intents;
  if (result?.kind !== 'debt' || result.debtType !== direction || result.person !== 'Ahmed' || result.amount !== amount) throw Error(phrase);
}
const [tea] = parseVoice('chai 50',ctx).intents;
if (tea?.kind !== 'add' || tea.entries[0]?.type !== 'expense' || tea.entries[0]?.amount !== 50) throw Error('chai 50');
const catName = (id?: number) => categories.find((c) => c.id === id)?.name;
const accName = (id?: number) => accounts.find((c) => c.id === id)?.name;
const dateOf = (d: number | string) => (typeof d === 'number' ? addDays(TODAY, d) : d);
const verbose = process.argv.includes('-v');

function checkEntry(e: DraftEntry, x: E): string[] {
  const errs: string[] = [];
  if (x.a !== undefined && e.amount !== x.a) errs.push(`amount ${e.amount} != ${x.a}`);
  if (x.c && catName(e.categoryId) !== x.c) errs.push(`cat ${catName(e.categoryId) ?? 'NEW:' + e.newCategory?.name} != ${x.c}`);
  if (x.nc && e.newCategory?.name.toLowerCase() !== x.nc.toLowerCase()) errs.push(`newCat ${e.newCategory?.name} != ${x.nc}`);
  if (x.t && e.title.toLowerCase() !== x.t.toLowerCase()) errs.push(`title "${e.title}" != "${x.t}"`);
  if (x.th && !e.title.toLowerCase().includes(x.th.toLowerCase())) errs.push(`title "${e.title}" lacks "${x.th}"`);
  if (x.d !== undefined && e.date !== dateOf(x.d)) errs.push(`date ${e.date} != ${dateOf(x.d)}`);
  if (x.acc && accName(e.accountId) !== x.acc) errs.push(`acc ${accName(e.accountId)} != ${x.acc}`);
  if (x.to && accName(e.toAccountId) !== x.to) errs.push(`to ${accName(e.toAccountId)} != ${x.to}`);
  const ty = x.ty ?? (x.to ? 'transfer' : undefined);
  if (ty && e.type !== ty) errs.push(`type ${e.type} != ${ty}`);
  if (!x.ty && !x.to && e.type !== 'expense' && x.c && categories.find((c) => c.name === x.c)?.type === 'expense') errs.push(`type ${e.type} != expense`);
  if (x.fx && (e.foreignAmount?.value !== x.fx[0] || e.foreignAmount?.currency !== x.fx[1])) errs.push(`fx ${JSON.stringify(e.foreignAmount)} != ${x.fx}`);
  if (e.type === 'transfer' && (e.newCategory || e.categoryId != null)) errs.push('transfer carries a category');
  return errs;
}

function check(c: Case, intents: VoiceIntent[]): string[] {
  const i = intents[0];
  if (!i) return ['no intent'];
  if (i.kind !== c.k) return [`kind ${i.kind} != ${c.k} ${JSON.stringify(i).slice(0, 160)}`];
  const errs: string[] = [];
  switch (c.k) {
    case 'add': {
      const got = (i as Extract<VoiceIntent, { kind: 'add' }>).entries;
      if (got.length !== c.e.length) errs.push(`entries ${got.length} != ${c.e.length}`);
      c.e.forEach((x, n) => { if (got[n]) errs.push(...checkEntry(got[n], x).map((m) => (c.e.length > 1 ? `#${n + 1} ${m}` : m))); });
      break;
    }
    case 'debt': {
      const d = i as Extract<VoiceIntent, { kind: 'debt' }>;
      if (d.person.toLowerCase() !== c.person.toLowerCase()) errs.push(`person ${d.person} != ${c.person}`);
      if (d.debtType !== c.dt) errs.push(`type ${d.debtType} != ${c.dt}`);
      if (d.amount !== c.a) errs.push(`amount ${d.amount} != ${c.a}`);
      if (c.d !== undefined && d.date !== dateOf(c.d)) errs.push(`date ${d.date} != ${dateOf(c.d)}`);
      break;
    }
    case 'debt-settle': {
      const d = i as Extract<VoiceIntent, { kind: 'debt-settle' }>;
      if (d.person.toLowerCase() !== c.person.toLowerCase()) errs.push(`person ${d.person} != ${c.person}`);
      if (d.amount !== c.a) errs.push(`amount ${d.amount} != ${c.a}`);
      if (c.id !== undefined && d.debtId !== c.id) errs.push(`debtId ${d.debtId} != ${c.id}`);
      break;
    }
    case 'delete': {
      const d = i as Extract<VoiceIntent, { kind: 'delete' }>;
      if (d.targetTxId !== c.target) errs.push(`target ${d.targetTxId} != ${c.target}`);
      break;
    }
    case 'edit': {
      const d = i as Extract<VoiceIntent, { kind: 'edit' }>;
      if (d.targetTxId !== c.target) errs.push(`target ${d.targetTxId} != ${c.target}`);
      for (const [k, v] of Object.entries(c.patch)) {
        if ((d.patch as Record<string, unknown>)[k] !== v) errs.push(`patch.${k} ${(d.patch as Record<string, unknown>)[k]} != ${v}`);
      }
      if (c.nc && d.newCategory?.name.toLowerCase() !== c.nc.toLowerCase()) errs.push(`newCat ${d.newCategory?.name} != ${c.nc}`);
      break;
    }
    case 'question': {
      const d = i as Extract<VoiceIntent, { kind: 'question' }>;
      if (!d.answer.toLowerCase().includes(c.has.toLowerCase())) errs.push(`answer "${d.answer}" lacks "${c.has}"`);
      break;
    }
  }
  return errs;
}

let pass = 0;
const fails: string[] = [];
for (const c of cases) {
  let errs: string[];
  try {
    errs = check(c, parseVoice(c.s, ctx).intents);
  } catch (err) {
    errs = [`THREW ${(err as Error).stack}`];
  }
  if (errs.length) fails.push(`FAIL  ${JSON.stringify(c.s)}\n      ${errs.join('\n      ')}`);
  else {
    pass++;
    if (verbose) console.log(`ok    ${c.s}`);
  }
}
for (const f of fails) console.log(f);

// performance: 5,000 transactions in context
const big: Transaction[] = [];
const titles = ['Chai', 'Petrol', 'Sabzi', 'Doodh', 'Biryani', 'Rickshaw', 'Bijli ka bill', 'Load', 'Dawai', 'Kapray'];
for (let n = 0; n < 5000; n++) {
  big.push({ id: 1000 + n, type: 'expense', amount: 100 + (n % 50) * 10, title: `${titles[n % titles.length]} ${n % 7 ? '' : 'extra'}`.trim(), description: '', categoryId: (n % 15) + 1, accountId: 1, date: addDays(TODAY, -(n % 300)), time: '10:00', createdAt: 1_600_000_000_000 + n * 1000 });
}
const bigCtx = makeCtx({ transactions: big });
const sample = ['kal petrol dalwaya 3000 ka', 'sabzi 250 aur doodh 180', 'do sau pachas ki chai', 'Ahmed ko 5000 udhaar diye', 'chai wali entry hatao', 'is mahine kitna kharcha hua'];
let t0 = performance.now();
parseVoice(sample[0], bigCtx); // first call builds learned maps
const firstMs = performance.now() - t0;
const runs = 200;
t0 = performance.now();
for (let r = 0; r < runs; r++) parseVoice(sample[r % sample.length], bigCtx);
const avg = (performance.now() - t0) / runs;

const total = cases.length;
console.log(`\n${pass}/${total} passed (${((pass / total) * 100).toFixed(1)}%)`);
console.log(`lexicon terms: ${lexiconSize()}`);
console.log(`perf (5,000 tx): first call ${firstMs.toFixed(1)} ms (builds learned maps), then avg ${avg.toFixed(2)} ms per parse`);
if (pass / total < 0.95 || avg >= 5) process.exitCode = 1;

// sub-categories (DB v4 built-in set)
await import('./sub-cases.ts');
await import('./lang-cases.ts');
await import('./real-cases.ts');
await import('./command-cases.ts');
await import('./place-cases.ts');
await import('./price-cases.ts');
