// Copies the offline photo reader (Tesseract, Apache-2.0) into public/ocr so it is served from
// this app's own origin. No CDN: photos and text never leave the phone. Runs before dev and build.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'public', 'ocr');
mkdirSync(dest, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
for (const [from, to] of files) {
  const src = join(root, from), out = join(dest, to);
  if (!existsSync(src)) throw new Error(`[copy-ocr] missing ${from}. Run npm ci.`);
  if (existsSync(out) && statSync(out).size === statSync(src).size) continue;
  copyFileSync(src, out);
}
console.log('[copy-ocr] public/ocr ready');
