// Generates PNG app icons from public/icon.svg.
// Usage: node scripts/generate-icons.mjs   (dev dependency: @resvg/resvg-js)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const svg = readFileSync(join(root, 'public', 'icon.svg'), 'utf8');

// Maskable: full-bleed square background, glyph scaled into the 80% safe zone.
const inner = svg
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<rect width="512" height="512" rx="116"[^>]*\/>/, '');
const defs = (svg.match(/<defs>[\s\S]*?<\/defs>/) || [''])[0];
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  <rect width="512" height="512" fill="url(#hf-bg)"/>
  <g transform="translate(256 256) scale(0.78) translate(-256 -256)">${inner.replace(defs, '')}</g>
</svg>`;
// Apple touch icon: iOS adds its own rounded corners, so use a square background.
const apple = maskable.replace('scale(0.78)', 'scale(0.9)');

function render(src, size, file) {
  const png = new Resvg(src, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(join(outDir, file), png);
  console.log(`icons/${file} ${size}x${size} ${png.length} bytes`);
}

render(svg, 192, 'icon-192.png');
render(svg, 512, 'icon-512.png');
render(maskable, 512, 'icon-512-maskable.png');
render(apple, 180, 'apple-touch-icon.png');
writeFileSync(join(outDir, 'icon-maskable.svg'), maskable);
