// Run: node scripts/categories/migrate-test.ts
// Proves the DB v4 category merge on a v3-style database: old defaults (one renamed), a custom category,
// transactions -> everything kept, keys assigned, new built-ins added exactly once (merge run twice).
import assert from 'node:assert/strict';
import type { Category, Transaction } from '../../lib/types';
import { BUILT_INS, mergeBuiltIns, type CategoryTableLike } from '../../lib/default-categories.ts';

class MemTable implements CategoryTableLike {
  rows = new Map<number, Category>();
  next = 1;
  async toArray() { return [...this.rows.values()].map((r) => ({ ...r })); }
  async update(id: number, changes: Partial<Category>) { const r = this.rows.get(id); if (!r) return 0; Object.assign(r, changes); return 1; }
  async bulkAdd(items: Category[]) { return items.map((it) => { const id = this.next++; this.rows.set(id, { ...it, id }); return id; }); }
}

const V3_DEFAULTS: Array<[string, 'expense' | 'income', string, string]> = [
  ['Food & Dining', 'expense', 'Utensils', '#f59e0b'], ['Tea & Snacks', 'expense', 'Coffee', '#f97316'],
  ['Groceries', 'expense', 'ShoppingCart', '#10b981'], ['Home & Rent', 'expense', 'Home', '#3b82f6'],
  ['Bills & Utilities', 'expense', 'Zap', '#eab308'], ['Transport', 'expense', 'Car', '#06b6d4'],
  ['Fuel', 'expense', 'Fuel', '#6366f1'], ['Health & Meds', 'expense', 'HeartPulse', '#ef4444'],
  ['Shopping', 'expense', 'ShoppingBag', '#ec4899'], ['Mobile & Net', 'expense', 'Smartphone', '#8b5cf6'],
  ['Family & Kids', 'expense', 'Baby', '#14b8a6'], ['Gifts & Charity', 'expense', 'Gift', '#f43f5e'],
  ['Education', 'expense', 'BookOpen', '#0ea5e9'], ['Fitness & Gym', 'expense', 'Dumbbell', '#84cc16'],
  ['Other Expense', 'expense', 'Tag', '#64748b'], ['Salary', 'income', 'Briefcase', '#10b981'],
  ['Freelance', 'income', 'Laptop', '#3b82f6'], ['Business', 'income', 'TrendingUp', '#8b5cf6'],
  ['Bonus', 'income', 'Award', '#f59e0b'], ['Other Income', 'income', 'Coins', '#14b8a6'],
];

const t = new MemTable();
await t.bulkAdd(V3_DEFAULTS.map(([name, type, icon, color]) => ({ name, type, icon, color })));
t.rows.get(2)!.name = 'Chai Pani'; // user renamed "Tea & Snacks"
await t.bulkAdd([
  { name: 'Biryani', type: 'expense', icon: 'Utensils', color: '#000000' }, // custom (id 21)
  { name: 'Committee', type: 'expense', icon: 'Users', color: '#14b8a6' }, // made by the committee feature (id 22)
]);
const txs: Transaction[] = [1, 2, 7, 21, 22, 16].map((categoryId, i) => ({
  id: i + 1, type: categoryId === 16 ? 'income' : 'expense', amount: 100, title: 'x', description: '', categoryId,
  accountId: 1, date: '2026-12-01', time: '10:00', createdAt: i,
}));
const txBefore = JSON.stringify(txs);
const before = await t.toArray();

const r1 = await mergeBuiltIns(t);
const after1 = await t.toArray();
const r2 = await mergeBuiltIns(t);
const after2 = await t.toArray();

// nothing deleted, names untouched
for (const b of before) {
  const a = after1.find((x) => x.id === b.id);
  assert.ok(a, `category ${b.id} kept`);
  assert.equal(a!.name, b.name, 'name unchanged');
  assert.equal(a!.icon, b.icon);
  assert.equal(a!.color, b.color);
}
assert.equal(after1.find((c) => c.id === 1)!.key, 'food');
assert.equal(after1.find((c) => c.id === 15)!.key, 'other_exp');
assert.equal(after1.find((c) => c.id === 2)!.key, 'tea');
assert.equal(after1.find((c) => c.id === 2)!.customName, true, 'renamed default keeps its own name');
assert.equal(after1.find((c) => c.id === 21)!.key, undefined, 'custom category untouched');
assert.equal(after1.find((c) => c.id === 22)!.key, 'committee', 'existing Committee reused, not duplicated');
// every built-in exactly once, subs under the right parent and type
for (const b of BUILT_INS) {
  const hits = after1.filter((c) => c.key === b.key);
  assert.equal(hits.length, 1, `${b.key} exactly once`);
  if (b.parent) {
    const p = after1.find((c) => c.id === hits[0].parentId);
    assert.equal(p?.key, b.parent, `${b.key} parent`);
    assert.equal(hits[0].type, p!.type);
  }
}
assert.equal(after1.length, before.length + r1.added);
assert.equal(after1.length, BUILT_INS.length + 1, 'built-ins + 1 custom');
// second run: no-op
assert.equal(r2.added, 0);
assert.equal(r2.keyed, 0);
assert.deepEqual(after2, after1);
assert.equal(JSON.stringify(txs), txBefore, 'transactions untouched');
for (const tx of txs) assert.ok(after2.some((c) => c.id === tx.categoryId), 'tx category still exists');

// fresh install
const fresh = new MemTable();
const rf = await mergeBuiltIns(fresh);
assert.equal(rf.added, BUILT_INS.length);
assert.equal((await mergeBuiltIns(fresh)).added, 0);

console.log(`migration ok: kept ${before.length}, keyed ${r1.keyed}, added ${r1.added}; rerun added ${r2.added}; fresh install ${rf.added}`);
