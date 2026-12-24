// Password-locked backup: round trip, wrong password, tampering, plain files untouched. Synthetic data.
import assert from 'node:assert/strict';
import { isLockedBackup, lockBackup, unlockBackup } from '../lib/backup-lock';

async function main() {
const plain = JSON.stringify({ version: 4, bookId: 'b1', data: { transactions: [{ id: 1, title: 'Chai', amount: 50 }] } });
const locked = await lockBackup(new Blob([plain], { type: 'application/json' }), 'secret123');
const file = new File([locked], 'hisabflow-backup-locked-x.json');
assert.equal(await isLockedBackup(file), true);
assert.equal(await isLockedBackup(new File([plain], 'p.json')), false);
assert.ok(!(await locked.text()).includes('Chai'), 'locked file must not contain plain text');
assert.equal(await (await unlockBackup(file, 'secret123')).text(), plain);
await assert.rejects(unlockBackup(file, 'wrong-pass'), /BAD_PASSWORD/);
const tampered = (await locked.text()).replace(/"data":"(.)/, (_m, c) => `"data":"${c === 'A' ? 'B' : 'A'}`);
await assert.rejects(unlockBackup(new File([tampered], 't.json'), 'secret123'), /BAD_PASSWORD/);
console.log('PASS locked backup round trip, wrong password, tampering');
}
main().catch((e) => { console.error(e); process.exit(1); });
