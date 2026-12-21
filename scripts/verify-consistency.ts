// npx tsx scripts/verify-consistency.ts
// Every write targets a fresh, process-local IndexedDB factory.
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { createLedgerReader } from '../lib/ledger-reader';
import Dexie from 'dexie';
import { MoneyTrackerDB } from '../lib/db';
import type { Account, Transaction } from '../lib/types';

type Summary = { key: string; balance?: number; income?: number; expense?: number };

export async function verifyConsistency(store: MoneyTrackerDB, step: string) {
  const [accounts, entries, rows] = await store.transaction('r', ['transactions','accounts','summaries'],
    () => Promise.all([store.accounts.toArray(), store.transactions.toArray(), store.table<Summary>('summaries').toArray()]));
  const actual = new Map(rows.map(r => [r.key, r]));
  const expected = new Map<string, number>();
  const periods = new Map<string, { income: number; expense: number }>();
  const cents = (n: number) => Math.round(n * 100);
  for (const account of accounts) expected.set('account:' + account.id, cents(account.openingBalance));
  function change(id: number, delta: number) {
    const k = 'account:' + id;
    assert.ok(expected.has(k), step + ' unknown ' + k);
    expected.set(k, expected.get(k)! + delta);
  }
  // Independent integer sums: avoid sharing update logic or rounding errors.
  for (const tx of entries) {
    const n = cents(tx.amount);
    change(tx.accountId, tx.type === 'income' ? n : -n);
    if (tx.type === 'transfer') {
      change(tx.toAccountId!, n);
    } else {
      for (const k of ['month:' + tx.date.slice(0, 7), 'day:' + tx.date]) {
        const sums = periods.get(k) ?? { income: 0, expense: 0 };
        sums[tx.type] += n;
        periods.set(k, sums);
      }
    }
  }
  for (const account of accounts) {
    const key = 'account:' + account.id;
    const net = actual.get(key)?.balance ?? 0;
    assert.equal(cents(account.openingBalance + net), expected.get(key), step + ' ' + key);
  }
  for (const key of new Set([...periods.keys(), ...actual.keys()])) {
    if (key.startsWith('month:') || key.startsWith('day:')) {
      for (const field of ['income', 'expense'] as const) {
        assert.equal(cents(actual.get(key)?.[field] ?? 0), periods.get(key)?.[field] ?? 0, step + ' ' + key + ' ' + field);
      }
    } else if (key.startsWith('account:') && !expected.has(key)) {
      assert.equal(cents(actual.get(key)?.balance ?? 0), 0, step + ' stale ' + key);
    }
  }
  console.log('PASS', step, entries.length, 'entries');
}

const sample = (type: Transaction['type'], amount: number, date: string, accountId = 1): Transaction => ({
  type, amount, date, accountId, time: '09:00', createdAt: 1, title: 'Fixture', description: '',
  ...(type === 'transfer' ? { toAccountId: accountId === 1 ? 2 : 1 } : {}),
});

async function run() {
  const store = new MoneyTrackerDB();
  const legacy = new Dexie(store.name);
  legacy.version(5).stores({
    transactions: '++id,type,date,categoryId,accountId,toAccountId,title,createdAt,[type+date],[accountId+date]',
    accounts: '++id,name,type', categories: '++id,name,type,parentId,key', receipts: 'id',
    settings: '++id', budgets: '++id,categoryId', debts: '++id,personName,type,settled,date',
    recurring: '++id,type,dayOfMonth', bills: '++id,dueDay,active', committees: '++id,active', trash: 'id,deletedAt',
  });
  const accounts: Account[] = [125.25, -50.75, 42].map((openingBalance,i) => ({
    id: i + 1, name: String(i), type: 'cash', openingBalance, includeInNetWorth: true, icon:'Wallet', color:'#ffffff',
  }));
  await legacy.table('accounts').bulkAdd(accounts);
  await legacy.table('transactions').bulkAdd([
    sample('income', 1000.25, '2025-12-31'), sample('expense', 100.15, '2026-01-01'),
    sample('transfer', 250.75, '2026-01-03'),
  ]);
  const benchmark = process.argv.includes('--50k');
  if (benchmark) {
    for (let offset = 3; offset < 50000; offset += 1000) {
      await legacy.table('transactions').bulkAdd(Array.from({length:Math.min(1000,50000-offset)}, (_,i) =>
        sample(i%7===0?'transfer':i%3===0?'income':'expense', (i+1)/100,
          '2026-'+String(i%12+1).padStart(2,'0')+'-'+String(i%28+1).padStart(2,'0'), i%2+1)));
    }
  }
  legacy.close();
  const start = performance.now();
  await store.open();
  const tx = store.transactions;
  const read = createLedgerReader(store);
  const verify = async (step:string) => {
    await verifyConsistency(store, step);
    assert.deepEqual(await read(), await store.transactions.toArray(), step);
  };
  if (benchmark) {
    console.log('fake-indexeddb v5 to v6 open (ms)', Math.round(performance.now()-start));
    assert.equal(await tx.count(),50000);
    await verify('50k migration');
    store.close();
    return;
  }
  assert.equal(await tx.count(), 3);
  await verify('v5 migration');
  const id = await tx.add(sample('expense', 10.1, '2026-02-28'));
  await verify('add');
  await tx.update(id, { date:'2026-03-01', accountId:2, amount: 77.05, type:'income' });
  await verify('edit month, type, amount and account');
  await tx.put({...sample('transfer', 12.33, '2026-04-02', 2),id});
  await verify('transfer');
  const saved = (await tx.get(id))!;
  await store.transaction('rw',store.trash,tx, async () => {
    await store.trash.put({id, tx:saved, deletedAt:Date.now()});
    await tx.delete(id);
  });
  await verify('soft delete');
  await store.transaction('rw',store.trash,tx, async () => {
    await tx.put((await store.trash.get(id))!.tx);
    await store.trash.delete(id);
  });
  await verify('restore');
  await store.accounts.update(2, {openingBalance: 55.55});
  await verify('opening balance change');
  const before = await tx.toArray();
  await assert.rejects(store.transaction('rw', tx, async () => {
    await tx.update(id, {amount: 99999});
    await tx.delete(1);
    await tx.add(sample('income',42,'2027-05-07'));
    throw new Error('intentional rollback');
  }), /intentional rollback/);
  assert.deepEqual(await tx.toArray(), before);
  await verify('rollback');
  await tx.bulkAdd(Array.from({length: 500}, (_, i) =>
    sample(i%5===0?'transfer':i%3===0?'income':'expense', (i+1)/100,
      '2026-'+String(i%12+1).padStart(2,'0')+'-12', i%2+1)));
  assert.equal(await tx.count(), 504);
  await verify('bulk import');
  await tx.where('date').startsWith('2026-08').modify({date:'2026-09-30'});
  await verify('bulk edit');
  await tx.bulkDelete([1,2,3,4,5]);
  await verify('bulk delete');
  await store.transaction('rw', tx, async () => {
    await tx.clear();
    await tx.bulkPut(before);
  });
  await verify('replace from backup');
  store.close();
  await store.open();
  await verify('reopen');
  await store.table('summaries').update('account:1', {balance: -999999});
  await assert.rejects(verify('detect stale summary'), /detect stale summary account:1/);
  await store.rebuildSummaries();
  await verify('repair');
  await store.transaction('rw', tx, async () => {
    await Promise.all(Array.from({length: 24}, (_,i) =>
      tx.add(sample(i%2 ? 'income' : 'expense', 2.25+i, '2026-06-15'))));
  });
  assert.equal(await tx.count(), 28);
  await verify('24 concurrent adds sharing one transaction');
  await tx.bulkPut([
    {...sample('income', 99, '2026-07-01'), id:1},
    {...sample('expense', 44, '2026-06-15'), id:1001},
    {...sample('expense', 83, '2026-07-02',2), id:1},
    {...sample('transfer', 50, '2026-07-03'), id:1001},
  ]);
  assert.equal(await tx.count(), 29);
  assert.equal((await tx.get(1))?.amount,83);
  assert.equal((await tx.get(1001))?.amount,50);
  await verify('bulkPut repeated new and existing keys');
  await tx.clear();
  await verify('clear');
  store.close();
}

run().catch(error => { console.error(error); process.exitCode = 1; });
