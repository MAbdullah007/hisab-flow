// Runs after `next build` (npm "postbuild"). Writes the precache list + a per-build cache id
// into out/sw.js so the service worker can open the app instantly and fully offline.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/hisab-flow';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'out');
const swPath = join(out, 'sw.js');

if (!existsSync(swPath)) {
  console.error('[postbuild-sw] out/sw.js not found. Did `next build` (output: export) run?');
  process.exit(1);
}

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files.push(...walk(p));
    else files.push(p);
  }
  return files;
}

const toUrl = (abs) => `${BASE}/${relative(out, abs).split(sep).join('/')}`;

const staticFiles = walk(join(out, '_next', 'static')).filter((f) => !f.endsWith('.map'));
const extra = ['manifest.json', 'icon.svg', 'favicon.ico', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']
  .map((f) => join(out, f))
  .filter((f) => existsSync(f));

const hash = createHash('sha256');
const shell = join(out, 'index.html');
hash.update(readFileSync(swPath));
hash.update(readFileSync(shell));
const files = [...staticFiles, ...extra];
for (const f of files.sort()) {
  hash.update(f);
  hash.update(readFileSync(f));
}
const buildId = hash.digest('hex').slice(0, 12);
const precache = [`${BASE}/`, ...files.map(toUrl)];

let sw = readFileSync(swPath, 'utf8');
const before = sw;
sw = sw
  .replace(/\/\*__BUILD_ID__\*\/\s*'[^']*'/, JSON.stringify(buildId))
  .replace(/\/\*__PRECACHE__\*\/\s*\[[^\]]*\]/, JSON.stringify(precache));
if (sw === before) {
  console.error('[postbuild-sw] placeholders not found in sw.js');
  process.exit(1);
}
writeFileSync(swPath, sw);
writeFileSync(join(out, 'precache-manifest.json'), JSON.stringify({ buildId, files: precache }, null, 2));

const bytes = files.reduce((s, f) => s + statSync(f).size, statSync(shell).size);
console.log(`[postbuild-sw] build ${buildId}: ${precache.length} files precached (${(bytes / 1024).toFixed(0)} KB)`);
