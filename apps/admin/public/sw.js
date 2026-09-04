<<<<<<< HEAD
/* Admin shell PWA (instalable en escritorio).
=======
/* ExperienceBT Admin — shell PWA (instalable en escritorio).
>>>>>>> cursor/platform-admin-panels
 * Cache-first same-origin GET; no cachea /api.
 * Cache name bumped so old pumpkin-* shells drop on activate.
 */
<<<<<<< HEAD
const CACHE = 'admin-shell-v3';
=======
const CACHE = 'ebt-admin-shell-v1';
>>>>>>> cursor/platform-admin-panels
const PRECACHE = ['/', '/login', '/manifest.json', '/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => undefined))),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'flush-offline-scans') {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((c) => c.postMessage({ type: 'FLUSH_OFFLINE_SCANS' }));
      }),
    );
  }
});
