// Sub-category cases (DB v4): a user with the full built-in set (keys + subs) and one custom sub.
// Expectation "Parent › Sub" (or just "Parent"). Run as part of npm run test:voice.
import type { Category, Transaction } from '../../lib/types';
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
const food = rows.find((c) => c.key === 'food')!;
rows.push({ id: rows.length + 1, name: 'Biryani', type: 'expense', icon: 'Utensils', color: '#000', parentId: food.id });
const tea = rows.find((c) => c.key === 'tea')!;
// history: "Samosa" was saved under the PARENT Tea & Snacks -> learned wins, no sub
const history: Transaction[] = [
  { id: 1, type: 'expense', amount: 80, title: 'Samosa', description: '', categoryId: tea.id, accountId: 1, date: '2026-12-10', time: '10:00', createdAt: 1 },
];

const ctx = makeCtx({ categories: rows, transactions: [] });
const learnedCtx = makeCtx({ categories: rows, transactions: history });
const label = (id?: number) => {
  const c = rows.find((x) => x.id === id);
  if (!c) return 'NONE';
  const p = c.parentId != null ? rows.find((x) => x.id === c.parentId) : undefined;
  return p ? `${p.name} › ${c.name}` : c.name;
};

const CASES: Array<[string, string, 'learned'?]> = [
  ['petrol 3000', 'Fuel › Petrol'],
  ['kal petrol dalwaya 3000 ka', 'Fuel › Petrol'],
  ['cng 1500', 'Fuel › CNG'],
  ['chai 50', 'Tea & Snacks › Chai'],
  ['samosa 80', 'Tea & Snacks › Samosa & Pakora'],
  ['lunch 450', 'Food & Dining › Lunch'],
  ['dinner 1200', 'Food & Dining › Dinner'],
  ['nashta 200', 'Food & Dining › Breakfast'],
  ['biryani 450', 'Food & Dining › Biryani'],
  ['foodpanda 1500', 'Food & Dining › Food delivery'],
  ['bijli ka bill 4500', 'Bills & Utilities › Electricity'],
  ['lesco 6000', 'Bills & Utilities › Electricity'],
  ['gas ka bill 1200', 'Bills & Utilities › Gas'],
  ['kiraya 25000', 'Home & Rent › Rent'],
  ['careem 350', 'Transport › Ride apps'],
  ['rickshaw 200', 'Transport › Rickshaw'],
  ['zakat 10000', 'Gifts & Charity › Zakat'],
  ['barber 500', 'Personal Care › Barber'],
  ['haircut 400', 'Personal Care › Barber'],
  ['netflix 1100', 'Entertainment › Subscriptions'],
  ['pubg uc 800', 'Entertainment › Games'],
  ['bike ki qist 5000', 'Installments › Bike qist'],
  ['qist 3000', 'Installments'],
  ['committee 10000', 'Committee'],
  ['load 500', 'Mobile & Net › Load'],
  ['dawai 900', 'Health & Meds › Medicines'],
  ['doodh 180', 'Groceries › Milk & Dahi'],
  ['sabzi 250', 'Groceries › Sabzi'],
  ['school fees 8000', 'Education › School fees'],
  ['umrah 300000', 'Travel › Umrah / Hajj'],
  ['gym 3000', 'Fitness & Gym › Gym fees'],
  ['kapray 4000', 'Shopping › Clothes'],
  ['daraz se order 2500', 'Shopping › Online shopping'],
  ['salary 85000 mili', 'Salary'],
  ['eidi mili 5000', 'Gifts received › Eidi'],
  ['500 lunch mein', 'Food & Dining › Lunch'],
  ['samosa 80', 'Tea & Snacks', 'learned'],
];

let pass = 0;
const fails: string[] = [];
for (const [s, want, mode] of CASES) {
  let got = 'NONE';
  try {
    const i = parseVoice(s, mode ? learnedCtx : ctx).intents[0];
    const e: DraftEntry | undefined = i?.kind === 'add' ? i.entries[0] : undefined;
    got = e ? label(e.categoryId) : `kind ${i?.kind}`;
  } catch (err) {
    got = `THREW ${(err as Error).message}`;
  }
  if (got === want) pass++;
  else fails.push(`FAIL  ${JSON.stringify(s)}${mode ? ' (learned)' : ''}\n      ${got} != ${want}`);
}
for (const f of fails) console.log(f);
console.log(`sub-categories: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
