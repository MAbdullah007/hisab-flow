import { parseVoice } from '../../lib/voice/parse.ts';
import { makeCtx, categories, accounts } from './fixture.ts';
const ctx = makeCtx();
const cn = (id?: number) => categories.find((c) => c.id === id)?.name;
const an = (id?: number) => accounts.find((c) => c.id === id)?.name;
for (const p of process.argv.slice(2)) {
  const plan = parseVoice(p, ctx);
  for (const i of plan.intents) {
    if (i.kind === 'add') for (const e of i.entries) console.log(`${p.padEnd(42)} | ${e.type} amt=${e.amount} title="${e.title}" cat=${cn(e.categoryId) ?? (e.newCategory ? 'NEW:' + e.newCategory.name : '-')} acc=${an(e.accountId)}${e.toAccountId ? '->' + an(e.toAccountId) : ''} date=${e.date}${e.foreignAmount ? ' fx=' + JSON.stringify(e.foreignAmount) : ''} c=${e.confidence} | ${e.why}`);
    else console.log(`${p.padEnd(42)} | ${JSON.stringify(i)}`);
  }
}
