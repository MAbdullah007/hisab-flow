// Tiny static server for the exported site under /hisab-flow (like GitHub Pages).
// Usage: node scripts/serve-out.mjs [port]   then open http://localhost:4173/hisab-flow/
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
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
  res.writeHead(200, { 'Content-Type': TYPES[extname(target)] || 'application/octet-stream' });
  createReadStream(target).pipe(res);
}).listen(port, () => console.log(`Serving out/ at http://localhost:${port}${BASE}/`));
