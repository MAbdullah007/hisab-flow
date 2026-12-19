// Category + move commands, and word-order freedom for adds. Full built-in set + the user's own "Biryani" (sub of Food)
// and "Gym Club" (root). Run as part of npm run test:voice.
import type { Category, Transaction } from '../../lib/types';
import type { VoiceIntent } from '../../lib/voice/types';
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
const byKey = (k: string) => rows.find((c) => c.key === k)!;
const food = byKey('food');
const biryani: Category = { id: 900, name: 'Biryani', type: 'expense', icon: 'Utensils', color: '#000', parentId: food.id };
const gymClub: Category = { id: 901, name: 'Gym Club', type: 'expense', icon: 'Dumbbell', color: '#000' };
rows.push(biryani, gymClub);
const label = (id?: number) => {
  const c = rows.find((x) => x.id === id);
  if (!c) return 'NONE';
  const p = c.parentId != null ? rows.find((x) => x.id === c.parentId) : undefined;
  return p ? `${p.name} › ${c.name}` : c.name;
};

let ts = 1_700_000_000_000;
const tx = (id: number, title: string, amount: number, key: string | number, d: number): Transaction => ({
  id, title, amount, categoryId: typeof key === 'number' ? key : byKey(key).id, date: addDays(TODAY, d), accountId: 1, type: 'expense',
  description: '', time: '10:00', createdAt: (ts += 60_000),
});
const history: Transaction[] = [
  tx(1, 'Chai', 50, 'tea.chai', -1),
  tx(2, 'Chai', 60, 'tea.chai', -3),
  tx(3, 'Careem', 400, 'transport.ride', -2), // Dec 17
  tx(4, 'Careem', 350, 'food', -5), // wrongly under Food, Dec 14
  tx(5, 'Careem', 300, 'food', -25), // November (last month)
  tx(6, 'Biryani', 450, 900, -1),
  tx(7, 'Petrol', 3000, 'fuel.petrol', 0),
  tx(8, 'Samosa', 80, 'tea.samosa', 0),
];
const ctx = makeCtx({ categories: rows, transactions: history });

type Want =
  | { k: 'cat-create'; name: string; parent?: string; type?: 'income' | 'expense'; exists?: boolean }
  | { k: 'cat-delete'; name: string; builtIn: boolean; found?: boolean }
  | { k: 'cat-rename'; from: string; to: string }
  | { k: 'move'; to: string; ids: number[] }
  | { k: 'edit'; target: number; cat: string }
  | { k: 'add'; a: number; c?: string; t?: string; d?: number; nc?: string };
const CASES: Array<[string, Want]> = [];
const w = (s: string, x: Want) => CASES.push([s, x]);

// ---- create
w('nayi category banao Biryani Special', { k: 'cat-create', name: 'Biryani special' });
w('Nayi category banao Karahi', { k: 'cat-create', name: 'Karahi' });
w('Karahi ki category bana do food mein', { k: 'cat-create', name: 'Karahi', parent: 'Food & Dining' });
w('food mein nayi category Karahi bana do', { k: 'cat-create', name: 'Karahi', parent: 'Food & Dining' });
w('add category Swimming', { k: 'cat-create', name: 'Swimming' });
w('category add karo petrol pump', { k: 'cat-create', name: 'Petrol pump' });
w('Create a new category called Pets', { k: 'cat-create', name: 'Pets' });
w('make a category Pets under Family', { k: 'cat-create', name: 'Pets', parent: 'Family & Kids' });
w('nayi income category banao YouTube', { k: 'cat-create', name: 'Youtube', type: 'income' });
w('Biryani ki category bana do food mein', { k: 'cat-create', name: 'Biryani', parent: 'Food & Dining', exists: true });
w('نئی کیٹیگری بناؤ کڑاہی', { k: 'cat-create', name: 'Karahi' });
w('नई कैटेगरी बनाओ कराही', { k: 'cat-create', name: 'Karahi' });

// ---- delete / hide
w('Biryani category hata do', { k: 'cat-delete', name: 'Biryani', builtIn: false });
w('Biryani category delete karo', { k: 'cat-delete', name: 'Biryani', builtIn: false });
w('remove category Biryani', { k: 'cat-delete', name: 'Biryani', builtIn: false });
w('delete the Gym Club category', { k: 'cat-delete', name: 'Gym Club', builtIn: false });
w('Committee category hata do', { k: 'cat-delete', name: 'Committee', builtIn: true });
w('remove the travel category', { k: 'cat-delete', name: 'Travel', builtIn: true });
w('بریانی کیٹیگری ہٹا دو', { k: 'cat-delete', name: 'Biryani', builtIn: false });
w('Xyz category hata do', { k: 'cat-delete', name: 'Xyz', builtIn: false, found: false });

// ---- rename
w('Biryani ka naam badal ke Khana rakh do', { k: 'cat-rename', from: 'Biryani', to: 'Khana' });
w('Biryani category ka naam Pulao kar do', { k: 'cat-rename', from: 'Biryani', to: 'Pulao' });
w('rename category Biryani to Rice', { k: 'cat-rename', from: 'Biryani', to: 'Rice' });
w('change the name of Gym Club category to Fitness Club', { k: 'cat-rename', from: 'Gym Club', to: 'Fitness club' });
w('بریانی کا نام بدل کے پلاؤ رکھ دو', { k: 'cat-rename', from: 'Biryani', to: 'Pulao' });

// ---- move entries
w('kal wali chai Food mein daal do', { k: 'move', to: 'Food & Dining', ids: [1] });
w('chai ki entries Tea se Food mein shift karo', { k: 'move', to: 'Food & Dining', ids: [1, 2] });
w('sab chai ki entries Food mein daal do', { k: 'move', to: 'Food & Dining', ids: [1, 2] });
w('is mahine ki sab Careem wali entries Transport mein daal do', { k: 'move', to: 'Transport', ids: [4] });
w('move all Careem entries to Transport', { k: 'move', to: 'Transport', ids: [4, 5] });
w('Careem ki saari entries Food se Transport mein shift karo', { k: 'move', to: 'Transport', ids: [4, 5] });
w('اس مہینے کی سب کریم والی انٹریز ٹرانسپورٹ میں ڈال دو', { k: 'move', to: 'Transport', ids: [4] });
w('last entry ki category Petrol kar do', { k: 'edit', target: 8, cat: 'Fuel › Petrol' });
w('pichli entry ki category food kar do', { k: 'edit', target: 8, cat: 'Food & Dining' });

// ---- mixed English / Roman Urdu commands
w('category banao Pets', { k: 'cat-create', name: 'Pets' });
w('please ek nayi category add kar do Medical Bills', { k: 'cat-create', name: 'Medical bills' });
w('create category Biryani in Food', { k: 'cat-create', name: 'Biryani', parent: 'Food & Dining', exists: true });
w('Biryani wali category delete kar do please', { k: 'cat-delete', name: 'Biryani', builtIn: false });
w('Careem ki entries ko Transport mein move karo', { k: 'move', to: 'Transport', ids: [4, 5] });
w("move yesterday's tea to Food", { k: 'move', to: 'Food & Dining', ids: [1] });
w('put all chai entries in Food', { k: 'move', to: 'Food & Dining', ids: [1, 2] });
w('pichle mahine ki Careem entries Transport mein daal do', { k: 'move', to: 'Transport', ids: [5] });
w('कल वाली चाय फूड में डाल दो', { k: 'move', to: 'Food & Dining', ids: [1] });
w('کل والی چائے فوڈ میں ڈال دو', { k: 'move', to: 'Food & Dining', ids: [1] });

// ---- adds still adds (amount said), any word order
w('nayi category Karahi mein 1200 daal do', { k: 'add', a: 1200, nc: 'Karahi' });
w('50 ki chai kal', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('kal ki chai 50', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('50 rupay chai ke', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', t: 'Chai' });
w('chai, kal, pachas', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1, t: 'Chai' });
w('pachas ki chai', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', t: 'Chai' });
w('add karo yaar chai pachas rupay ki', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', t: 'Chai' });
w('chai pachas rupay ki kal wali', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('sau rupay ki chai parson', { k: 'add', a: 100, c: 'Tea & Snacks › Chai', d: -2 });
w('dedh sau ki chai', { k: 'add', a: 150, c: 'Tea & Snacks › Chai' });
w('dhai sau ka samosa', { k: 'add', a: 250, c: 'Tea & Snacks › Samosa & Pakora' });
w('teen hazar ka petrol kal', { k: 'add', a: 3000, c: 'Fuel › Petrol', d: -1 });
w('do lakh kiraya', { k: 'add', a: 200000, c: 'Home & Rent › Rent' });
w('kal yaar petrol dalwaya na teen hazar ka', { k: 'add', a: 3000, c: 'Fuel › Petrol', d: -1 });
w('yesterday 50 tea', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('50 tea yesterday', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('rupees 50 tea', { k: 'add', a: 50, c: 'Tea & Snacks › Chai' });
w('chai ke liye 50 diye kal', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('کل کی چائے 50', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });
w('50 کی چائے', { k: 'add', a: 50, c: 'Tea & Snacks › Chai' });
w('पचास की चाय कल', { k: 'add', a: 50, c: 'Tea & Snacks › Chai', d: -1 });

function check(s: string, x: Want, i: VoiceIntent | undefined): string[] {
  if (!i) return ['no intent'];
  if (i.kind !== x.k) return [`kind ${i.kind} != ${x.k} ${JSON.stringify(i).slice(0, 200)}`];
  const e: string[] = [];
  switch (i.kind) {
    case 'cat-create': {
      const y = x as Extract<Want, { k: 'cat-create' }>;
      if (i.name.toLowerCase() !== y.name.toLowerCase()) e.push(`name ${i.name} != ${y.name}`);
      if ((y.parent ?? 'NONE') !== (i.parentId != null ? label(i.parentId) : 'NONE')) e.push(`parent ${label(i.parentId)} != ${y.parent}`);
      if (y.type && i.type !== y.type) e.push(`type ${i.type}`);
      if (!!y.exists !== (i.existingId != null)) e.push(`exists ${i.existingId}`);
      break;
    }
    case 'cat-delete': {
      const y = x as Extract<Want, { k: 'cat-delete' }>;
      if (i.name.toLowerCase() !== y.name.toLowerCase()) e.push(`name ${i.name} != ${y.name}`);
      if (i.builtIn !== y.builtIn) e.push(`builtIn ${i.builtIn}`);
      if ((y.found ?? true) !== (i.categoryId != null)) e.push(`found ${i.categoryId}`);
      break;
    }
    case 'cat-rename': {
      const y = x as Extract<Want, { k: 'cat-rename' }>;
      if (i.from !== y.from) e.push(`from ${i.from} != ${y.from}`);
      if (i.to.toLowerCase() !== y.to.toLowerCase()) e.push(`to ${i.to} != ${y.to}`);
      if (i.categoryId == null) e.push('not found');
      break;
    }
    case 'move': {
      const y = x as Extract<Want, { k: 'move' }>;
      if (label(i.toCategoryId) !== y.to) e.push(`to ${label(i.toCategoryId)} != ${y.to}`);
      if ([...i.txIds].sort().join() !== [...y.ids].sort().join()) e.push(`ids ${i.txIds} != ${y.ids}`);
      break;
    }
    case 'edit': {
      const y = x as Extract<Want, { k: 'edit' }>;
      if (i.targetTxId !== y.target) e.push(`target ${i.targetTxId} != ${y.target}`);
      if (label(i.patch.categoryId) !== y.cat) e.push(`cat ${label(i.patch.categoryId)} != ${y.cat}`);
      break;
    }
    case 'add': {
      const y = x as Extract<Want, { k: 'add' }>;
      const en = i.entries[0];
      if (i.entries.length !== 1) e.push(`entries ${i.entries.length}`);
      if (en.amount !== y.a) e.push(`amount ${en.amount} != ${y.a}`);
      if (y.c && label(en.categoryId) !== y.c) e.push(`cat ${label(en.categoryId)} != ${y.c}`);
      if (y.t && en.title.toLowerCase() !== y.t.toLowerCase()) e.push(`title ${en.title} != ${y.t}`);
      if (y.d !== undefined && en.date !== addDays(TODAY, y.d)) e.push(`date ${en.date}`);
      if (y.nc && en.newCategory?.name.toLowerCase() !== y.nc.toLowerCase()) e.push(`newCat ${en.newCategory?.name} != ${y.nc}`);
      break;
    }
  }
  return e;
}

let pass = 0;
const fails: string[] = [];
for (const [s, x] of CASES) {
  let errs: string[];
  try {
    errs = check(s, x, parseVoice(s, ctx).intents[0]);
  } catch (err) {
    errs = [`THREW ${(err as Error).stack}`];
  }
  if (errs.length) fails.push(`FAIL  ${JSON.stringify(s)}\n      ${errs.join('\n      ')}`);
  else pass++;
}
for (const f of fails) console.log(f);
console.log(`commands + word order: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
