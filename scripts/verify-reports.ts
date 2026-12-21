import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { db } from '../lib/db';
import { buildFullJsonBackup, importFromSpreadsheet, readReport } from '../lib/excel';

async function run() {
  const row='12-Dec-2026,10:15,Tea,50,expense';
  const file = new File([[
    'Date,Time,Description,Amount,Type',
    row,row,'01/02/2026,10:00,Tea,20,expense',
    '2026-12-12,99:99,Tea,20,expense',
    '2026-12-11,23:59,Salary,1000,income',
  ].join('\n')], 'history.csv');
  const preview = await importFromSpreadsheet(file,undefined,true);
  assert.deepEqual(preview.invalid,[4,5]);
  assert.equal(preview.expense,100);
  assert.equal(await db.accounts.count(),0);
  assert.equal((await importFromSpreadsheet(file)).imported,3);
  assert.equal((await importFromSpreadsheet(file)).imported,0);
  const report = await readReport({from:'2026-12-12',to:'2026-12-12'});
  assert.equal(report.opening,1000);
  assert.equal(report.transactions.length,2);
  assert.equal(report.liveBalances.get(report.accounts[0].id),900);
  await db.table('settings').add({pinHash:'private',pinSalt:'private',currency:'Rs'});
  await db.receipts.bulkAdd(Array.from({length:8},(_,i)=>({id:i+1,data:'abc'})));
  const backup = await buildFullJsonBackup();
  const text = await backup.blob.text();
  assert.ok(!text.includes('private'));
  assert.equal(JSON.parse(text).data.receipts.length,8);
  assert.equal(backup.count,3);
  console.log('PASS import dates, times, duplicate counts, preview, report, backup');
}
run().finally(()=>db.close());
