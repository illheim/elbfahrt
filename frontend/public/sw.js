/*
 * elb-fahrt.de service worker — deliberately minimal.
 *
 * Only job: when a page can't be loaded because there is no connection, show
 * /offline.html instead of the browser's error page. Nothing else is cached —
 * every request goes to the network as usual, so a deploy is live at once and
 * no stale data (rides, seats) can ever be shown from a cache.
 *
 * Bump VERSION when offline.html or the icon it shows changes.
 */
const VERSION = 'v1';
const CACHE = `elb-fahrt-offline-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('elb-fahrt-offline-') && k !== CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Page loads → network, offline page when that fails.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match(OFFLINE_URL, { ignoreSearch: true }))
    );
    return;
  }
  // The offline page's own icon → network, cached copy when offline.
  // Everything else (API calls, other images, map tiles) is left alone.
  if (new URL(req.url).pathname === '/icons/icon-192.png') {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
  }
});
