// Tiny static server for the exported site under /hisab-flow (like GitHub Pages, incl. gzip for text files).
// Usage: node scripts/serve-out.mjs [port]   then open http://localhost:4173/hisab-flow/
//        OUT_DIR=path/to/other/out node scripts/serve-out.mjs   (e.g. to compare two builds)
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
const GZIP = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);
const gzCache = new Map();
const port = Number(process.argv[2] || process.env.PORT || 4173);
const BASE = '/hisab-flow';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  if (url.pathname === '/' || url.pathname === BASE) {
    res.writeHead(302, { Location: `${BASE}/` });
    return res.end();
  }
  if (!url.pathname.startsWith(`${BASE}/`)) {
    res.writeHead(404);
    return res.end('not found');
  }
  let rel = decodeURIComponent(url.pathname.slice(BASE.length));
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(out, rel));
  if (!file.startsWith(out)) {
    res.writeHead(403);
    return res.end();
  }
  let target = file;
  if (!existsSync(target) && existsSync(`${target}.html`)) target = `${target}.html`;
  if (!existsSync(target) || statSync(target).isDirectory()) {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    return createReadStream(join(out, '404.html')).pipe(res);
  }
  const ext = extname(target);
  const type = TYPES[ext] || 'application/octet-stream';
  if (GZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const key = `${target}:${statSync(target).mtimeMs}`;
    let body = gzCache.get(key);
    if (!body) gzCache.set(key, (body = gzipSync(readFileSync(target))));
    res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.end(body);
  }
  res.writeHead(200, { 'Content-Type': type });
  createReadStream(target).pipe(res);
}).listen(port, () => console.log(`Serving out/ at http://localhost:${port}${BASE}/`));
