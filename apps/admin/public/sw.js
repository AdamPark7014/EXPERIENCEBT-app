/* ExperienceBT Admin — shell PWA (instalable en escritorio).
 * Páginas: red primero (offline: copia). /_next/static: caché primero. No cachea /api.
 * Cache name bumped so old pumpkin-* shells drop on activate.
 * v3: los iconos y el manifiesto pasaron a resolverse por Host; sin subir
 * la version, el shell cacheado seguiria sirviendo la calabaza de Pumpkin.
 */
const CACHE = 'ebt-admin-shell-v4';
const PRECACHE = ['/', '/login', '/scanner', '/manifest.json', '/icon-192.png'];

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

// Estrategia (12-12-2026): el HTML va SIEMPRE primero a la red. Antes era
// «cache-first» para todo y, tras cada despliegue, el HTML guardado pedía los
// /_next/static/* del build anterior (404): el panel salía sin estilos (letra
// tipo Times) y sin JavaScript. Ahora:
//  - Páginas (navegación): red primero; sin red, la copia guardada (offline).
//  - /_next/static/*: llevan hash en el nombre e inmutables → caché primero.
//  - Lo demás del mismo origen: red primero con respaldo en caché.
const isStatic = (url) => url.pathname.startsWith('/_next/static/');
const isPage = (req) =>
  req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

const putInCache = (req, res) => {
  if (res && res.ok && res.type === 'basic') {
    const clone = res.clone();
    void caches.open(CACHE).then((c) => c.put(req, clone));
  }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Nunca cachear llamadas a la API (aunque compartan origen en proxy).
  if (url.pathname.startsWith('/api/')) return;

  if (isStatic(url)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => putInCache(req, res))),
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => putInCache(req, res))
      .catch(() =>
        caches
          .match(req)
          .then((cached) => cached || (isPage(req) ? caches.match('/') : undefined))
          .then((cached) => cached || Response.error()),
      ),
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
