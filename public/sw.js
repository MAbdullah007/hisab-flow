/* HisabFlow service worker.
 * The build step (scripts/postbuild-sw.mjs) replaces BUILD_ID and PRECACHE in out/sw.js
 * with the current build's id and file list, so every deploy gets a fresh cache.
 * Strategy:
 *  - install: precache the app shell + every /_next/static file of this build
 *  - navigations: app shell from cache first (instant + offline), network fallback
 *  - /_next/static: cache-first (immutable, hashed names)
 *  - other same-origin GETs: stale-while-revalidate
 *  - only res.ok responses are ever cached
 *  - a new build waits until the page says SKIP_WAITING (page shows "Naya version tayyar hai")
 */
const BUILD_ID = /*__BUILD_ID__*/ 'dev';
const PRECACHE = /*__PRECACHE__*/ ['/hisab-flow/', '/hisab-flow/manifest.json', '/hisab-flow/icon.svg'];

const SCOPE = '/hisab-flow/';
const SHELL_URL = '/hisab-flow/';
const CACHE_PREFIX = 'hisabflow-';
const PRECACHE_NAME = `${CACHE_PREFIX}precache-${BUILD_ID}`;
const RUNTIME_NAME = `${CACHE_PREFIX}runtime-${BUILD_ID}`;

// The old app (before v7, caches named 'hisabflow-pwa-*') has no "update ready" button,
// so a waiting new worker would never take over. Detect that and take over at once.
let replacingLegacy = false;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => caches.keys())
      .then((keys) => {
        replacingLegacy = keys.some((k) => k.startsWith('hisabflow-pwa-'));
        // First install, or replacing the old app: activate right away.
        if (!self.registration.active || replacingLegacy) self.skipWaiting();
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        if (keys.some((k) => k.startsWith('hisabflow-pwa-'))) replacingLegacy = true;
        return Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) || k.startsWith('hisabflow-pwa-'))
            .filter((k) => k !== PRECACHE_NAME && k !== RUNTIME_NAME)
            .map((k) => caches.delete(k))
        );
      })
      .then(() => self.clients.claim())
      .then(async () => {
        // Pages still showing the old app: reload them once so the new app appears.
        if (!replacingLegacy) return;
        const wins = await self.clients.matchAll({ type: 'window' });
        await Promise.all(wins.map((c) => c.navigate(c.url).catch(() => undefined)));
      })
  );
});

function putIfOk(cacheName, request, response) {
  if (response && response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(cacheName).then((c) => c.put(request, copy)).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // App shell for page loads (ignores ?action=... etc.)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match(SHELL_URL, { cacheName: PRECACHE_NAME }).then(
        (cached) =>
          cached ||
          fetch(req)
            .then((res) => (url.pathname === SHELL_URL ? putIfOk(PRECACHE_NAME, SHELL_URL, res) : res))
            .catch(() => caches.match(SHELL_URL))
      )
    );
    return;
  }

  // Immutable hashed build assets
  if (url.pathname.startsWith(`${SCOPE}_next/static/`)) {
    event.respondWith(
      caches.match(req).then(
        (cached) => cached || fetch(req).then((res) => putIfOk(RUNTIME_NAME, req, res))
      )
    );
    return;
  }

  // Everything else: stale-while-revalidate
  event.respondWith(
    caches.match(req, { ignoreSearch: false }).then((cached) => {
      const network = fetch(req)
        .then((res) => putIfOk(RUNTIME_NAME, req, res))
        .catch(() => cached || Response.error());
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      return network;
    })
  );
});
