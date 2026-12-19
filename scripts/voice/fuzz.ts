// Robustness: random inputs must never throw.
import { parseVoice } from '../../lib/voice/parse.ts';
import { makeCtx } from './fixture.ts';
const words = ['chai', 'do', 'sau', 'hazar', 'kal', 'aaj', 'ko', 'se', 'mein', 'udhaar', 'diye', 'liye', 'wapas', 'entry', 'hatao', 'kar', 'category', 'date', '500', '1.5', 'lakh', 'aur', ',', 'jazzcash', 'cash', 'bank', 'kitna', 'pichli', 'saadhe', 'sawa', 'dedh', 'tarikh', '15', 'dollar', '$', '₹', 'k', 'kilo', 'ne', 'naya', 'ka', 'ki', 'چائے', '۵۰', 'transfer', 'nikale', '', '!!', '0', '-5', 'december', 'चाय', 'के', 'uske', 'key', 'one', 'fifty', 'point', 'hba1c', 'x-ray', 'ایڈ', 'add', 'category', 'banao', 'naam', 'badal', 'rakh', 'shift', 'entries', 'sab', 'food', 'remove', 'rename', 'to', 'is', 'mahine', 'kolachi', 'do', 'darya', 'saath', 'family', 'with', 'wali', 'hisaab', 'teen', 'samose', 'bbq', 'tonight'];
const ctxs = [makeCtx(), makeCtx({ transactions: [], debts: [], accounts: [], categories: [] })];
let n = 0;
let seed = 7;
const rnd = (m: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % m);
for (let i = 0; i < 20000; i++) {
  const len = rnd(9);
  const s = Array.from({ length: len }, () => words[rnd(words.length)]).join(' ');
  for (const c of ctxs) {
    try { parseVoice(s, c); n++; } catch (e) { console.log('THREW on', JSON.stringify(s), (e as Error).message); process.exit(1); }
  }
}
console.log(`fuzz ok: ${n} parses, no exceptions`);
