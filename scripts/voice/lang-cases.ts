// Answers + help text in the app language (ctx.lang). Run as part of npm run test:voice.
import { parseVoice } from '../../lib/voice/parse.ts';
import { makeCtx } from './fixture.ts';

const CASES: Array<[lang: 'en' | 'roman' | 'ur', s: string, has: string]> = [
  ['en', 'how much did i spend this month', 'This month you spent Rs'],
  ['en', 'petrol pe kitna kharch hua', 'you spent Rs 3,000 on Fuel'],
  ['en', 'balance kitna hai', 'Total balance is'],
  ['en', 'Ahmed se kitne lene hain', 'Ahmed owes you Rs 5,000'],
  ['en', 'aaj kitna kharch kiya', 'Today you spent'],
  ['en', 'blah blah', 'Sorry'],
  ['ur', 'is mahine kitna kharcha hua', 'اس مہینے کا کل خرچہ'],
  ['ur', 'sabse zyada kahan kharch hua', 'سب سے زیادہ'],
  ['ur', 'udhaar kitna hai', 'لینے ہیں Rs 5,000'],
  ['ur', 'blah blah', 'سمجھ نہیں آیا'],
  ['roman', 'is mahine kitna kharcha hua', 'Is mahine ka total kharcha'],
];

let pass = 0;
const fails: string[] = [];
for (const [lang, s, has] of CASES) {
  const i = parseVoice(s, makeCtx({ lang })).intents[0];
  const text = i?.kind === 'question' ? i.answer : i?.kind === 'unknown' ? i.message : `kind ${i?.kind}`;
  if (text.includes(has)) pass++;
  else fails.push(`FAIL  [${lang}] ${JSON.stringify(s)}\n      "${text}" lacks "${has}"`);
}
for (const f of fails) console.log(f);
console.log(`languages: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
