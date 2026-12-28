/*
 * Boletos sin señal. Solo atiende la página de una orden (`/orders/<id>`), la de «Mi cuenta» y sus archivos: la
 * portada, la compra y el pago pasan de largo, siempre van a la red. La página se guarda cuando el comprador ve sus
 * boletos (mensaje `guardar-pase`); los QR se dibujan en el teléfono con la llave que ya está en `localStorage`.
 */
const PREFIJO = 'ebt-pase:';
const MAX_ORDENES = 8;
const ESPERA_MS = 5000;
const RUTA_ORDEN = /^\/orders\/([\w-]{8,64})\/?$/;
const CUENTA = PREFIJO + 'cuenta';

/** Nombre de la copia y dirección bajo la que se guarda; `null` si la página no se atiende. */
function copiaDe(pathname) {
  const orden = pathname.match(RUTA_ORDEN);
  // Sin la llave de la orden en el índice: el enlace del correo y el de la compra abren la misma copia.
  if (orden) return { nombre: PREFIJO + orden[1], indice: `${self.location.origin}/orders/${orden[1]}` };
  if (/^\/cuenta\/?$/.test(pathname)) return { nombre: CUENTA, indice: `${self.location.origin}/cuenta` };
  return null;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function guardar({ url, recursos }) {
  const pagina = new URL(url);
  const copia = copiaDe(pagina.pathname);
  if (pagina.origin !== self.location.origin || !copia) return false;
  const res = await fetch(pagina.href, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) return false;

  const { nombre, indice } = copia;
  const cache = await caches.open(nombre);
  const quedan = new Set();
  // Primero los archivos: una página guardada sin sus archivos abriría en blanco.
  await Promise.all(
    recursos.map(async (r) => {
      const u = new URL(r, self.location.origin);
      if (u.origin !== self.location.origin || !u.pathname.startsWith('/_next/')) return;
      quedan.add(u.href);
      if (!(await cache.match(u.href))) await cache.add(u.href);
    }),
  );
  quedan.add(indice);
  await cache.put(indice, res);
  for (const viejo of await cache.keys()) if (!quedan.has(viejo.url)) await cache.delete(viejo);

  const ordenes = (await caches.keys()).filter((k) => k.startsWith(PREFIJO) && k !== nombre && k !== CUENTA);
  if (nombre !== CUENTA) await Promise.all(ordenes.slice(0, Math.max(0, ordenes.length - MAX_ORDENES + 1)).map((k) => caches.delete(k)));
  return true;
}

self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'guardar-pase') return;
  const responde = (ok) => e.ports[0]?.postMessage(ok);
  e.waitUntil(guardar(e.data).then(responde, () => responde(false)));
});

async function abrirPagina(request, { nombre, indice }) {
  const copia = async () => ((await caches.has(nombre)) ? (await caches.open(nombre)).match(indice) : undefined);
  const red = fetch(request);
  red.catch(() => undefined);
  let reloj;
  // Con mala señal la página puede tardar un minuto: a los 5 s se abre la copia.
  const tarde = new Promise((resolve) => {
    reloj = setTimeout(resolve, ESPERA_MS);
  });
  try {
    const res = await Promise.race([red, tarde]);
    if (res && res.status < 500) return res;
    return (await copia()) ?? res ?? (await red);
  } catch (fallo) {
    const guardada = await copia();
    if (guardada) return guardada;
    throw fallo;
  } finally {
    clearTimeout(reloj);
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    const copia = copiaDe(url.pathname);
    if (copia) e.respondWith(abrirPagina(request, copia));
    return;
  }
  // Archivos con huella en el nombre: la copia es idéntica a la de la red.
  if (url.pathname.startsWith('/_next/static/')) {
    e.respondWith(caches.match(request.url).then((r) => r ?? fetch(request)));
  } else if (url.pathname.startsWith('/_next/image')) {
    e.respondWith(
      fetch(request).catch(async (fallo) => {
        const guardada = await caches.match(request.url);
        if (guardada) return guardada;
        throw fallo;
      }),
    );
  }
});
