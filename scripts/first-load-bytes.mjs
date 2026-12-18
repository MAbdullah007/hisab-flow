// Prints the JS bytes the browser loads on first open: sum of <script src> chunks in out/index.html.
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
const html = readFileSync(join(out, 'index.html'), 'utf8');
const srcs = new Set([...html.matchAll(/(?:src|href)="\/hisab-flow(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]));
let total = 0;
let largest = 0;
for (const s of srcs) {
  const size = statSync(join(out, s)).size;
  total += size;
  largest = Math.max(largest, size);
  console.log(String(size).padStart(9), s);
}
console.log(`TOTAL ${total} bytes in ${srcs.size} scripts, largest ${largest} bytes`);
