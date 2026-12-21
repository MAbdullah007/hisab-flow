import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { applyVoicePlan } from '../lib/voice/execute';
import { db } from '../lib/db';
import { repay } from '../lib/repay';

async function run() {
  const row = {personName:'Test', type:'lent' as const, amount:500, paidAmount:0, settled:false,date:'2026-12-01', note:''};
  await db.debts.bulkAdd([row,row]);
  const stale = await db.debts.toArray();
  const save = () => repay(db,stale,600,row.date);
  const results = await Promise.allSettled([save(),save()]);
  const success = results.filter(r=>r.status==='fulfilled');
  assert.equal(success.length,1);
  const second = await repay(db,(await db.debts.toArray()).slice(1),200,row.date);
  await success[0].value();
  assert.deepEqual((await db.debts.toArray()).map(d=>d.paidAmount),[0,200]);
  await assert.rejects(success[0].value());
  await second();
  assert.deepEqual((await db.debts.toArray()).map(d=>d.paidAmount),[0,0]);
  assert.equal(await db.transactions.count(),0);
  const voice = await applyVoicePlan({transcript:'Test', intents:[{kind:'debt-settle',person:'Test',amount:50,debtId:stale[0].id,direction:'lent'}]});
  await repay(db, await db.debts.toArray(), 100, row.date);
  await voice.undo();
  assert.deepEqual((await db.debts.toArray()).map(d=>d.paidAmount),[100,0]);
  db.close();
  console.log('PASS concurrent payments, undo and account isolation');
}
void run();
