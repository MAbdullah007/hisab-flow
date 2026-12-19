// Rough bundle-size check for the voice engine: transpile + concatenate + terser (Next's copy).
// Usage: node scripts/voice/size.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const { minify } = require('next/dist/compiled/terser');

const sets = {
  'parser (parseVoice + lexicon)': ['normalize.ts', 'numbers.ts', 'dates.ts', 'lexicon.ts', 'learn.ts', 'match.ts', 'question.ts', 'commands.ts', 'parse.ts'],
  'parser + speech': ['normalize.ts', 'numbers.ts', 'dates.ts', 'lexicon.ts', 'learn.ts', 'match.ts', 'question.ts', 'commands.ts', 'parse.ts', 'speech.ts'],
};
for (const [label, files] of Object.entries(sets)) {
  let all = '';
  for (const f of files) {
    let js = ts.transpileModule(fs.readFileSync(new URL(`../../lib/voice/${f}`, import.meta.url), 'utf8'), { compilerOptions: { target: 99, module: 99 } }).outputText;
    js = js.replace(/^import [\s\S]*?;$/gm, '').replace(/^export \{[^}]*\}.*$/gm, '').replace(/^export /gm, '');
    all += `\n${js}`;
  }
  all = `(function(){${all}\nglobalThis.__v={parseVoice};})();`;
  const r = await minify(all, { compress: true, mangle: true });
  console.log(`${label}: ${(r.code.length / 1024).toFixed(1)} KB minified, ${(zlib.gzipSync(r.code).length / 1024).toFixed(1)} KB gzip`);
}
