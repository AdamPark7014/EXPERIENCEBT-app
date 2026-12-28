/**
 * Deja la página de la orden (o la de la cuenta) guardada en el teléfono para que abra sin señal en la puerta (`public/pases-sw.js`).
 * Los pases van aparte, en `localStorage` (`lib/dynamic-qr.ts`). Si el navegador no lo permite, no pasa nada: la
 * página sigue funcionando con red.
 */
const MARCA = 'ebt-pase-guardado:';

/** Archivos de esta página: si cambian (versión nueva de la tienda) o cambian los pases, se guarda otra vez. */
function archivosDeLaPagina(): string[] {
  const vistos = performance.getEntriesByType('resource').map((r) => r.name);
  const pedidos = Array.from(document.querySelectorAll<HTMLElement>('script[src], link[rel="stylesheet"]')).map(
    (n) => (n as HTMLScriptElement).src || (n as HTMLLinkElement).href,
  );
  const base = `${window.location.origin}/_next/`;
  return [...new Set([...vistos, ...pedidos])].filter((u) => u.startsWith(base)).sort();
}

export function guardarPaseSinSenal(publicId: string, pases: string): Promise<boolean> {
  return guardarPagina(`/orders/${publicId}`, publicId, pases);
}

/** «Mi cuenta» sin señal: abre con la copia de las compras (`lib/cuenta.ts`) y desde ahí cada QR. */
export function guardarCuentaSinSenal(): Promise<boolean> {
  return guardarPagina('/cuenta', 'cuenta', '');
}

async function guardarPagina(ruta: string, clave: string, contenido: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  if (window.location.pathname.replace(/\/$/, '') !== ruta) return false;
  try {
    await navigator.serviceWorker.register('/pases-sw.js', { updateViaCache: 'none' });
    const listo = await navigator.serviceWorker.ready;
    const recursos = archivosDeLaPagina();
    const firma = `${contenido}|${recursos.filter((u) => /\.(js|css)$/.test(u)).join('|')}`;
    if (localStorage.getItem(MARCA + clave) === firma) return true;
    const guardada = await new Promise<boolean>((resolve) => {
      const canal = new MessageChannel();
      const reloj = window.setTimeout(() => resolve(false), 20_000);
      canal.port1.onmessage = (e) => {
        window.clearTimeout(reloj);
        resolve(e.data === true);
      };
      listo.active?.postMessage({ tipo: 'guardar-pase', url: window.location.href, recursos }, [canal.port2]);
    });
    if (guardada) localStorage.setItem(MARCA + clave, firma);
    return guardada;
  } catch {
    return false; // navegación privada, sin espacio o sin soporte
  }
}
