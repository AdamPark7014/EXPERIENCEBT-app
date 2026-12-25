import { NextResponse, type NextRequest } from 'next/server';
import { parseExperienceHost } from '@boletera/shared';

function readHost(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-host');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.headers.get('host') ?? '';
}

function isLocalDev(hostname: string): boolean {
  const host = hostname.split(':')[0]!.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

/**
 * Página de boletos fuera de internet (13-12-2026): el admin la apaga al terminar el evento y aquí
 * se responde 410 sin tocar datos. Se consulta a la API (red interna o el mismo host) con caché de 30 s;
 * si la API no contesta, la tienda sigue abierta.
 */
const OFFLINE_TTL_MS = 30_000;
const offlineCache = new Map<string, { offline: boolean; at: number }>();

async function storefrontOffline(hostname: string, slug: string): Promise<boolean> {
  const hit = offlineCache.get(slug);
  if (hit && Date.now() - hit.at < OFFLINE_TTL_MS) return hit.offline;
  let offline = hit?.offline ?? false;
  // Mientras se consulta, las demás visitas usan lo último sabido: una sola consulta cada 30 s.
  if (hit) hit.at = Date.now();
  // Primero la API por la red interna de Docker; si no, por el host público.
  const bases = [process.env.STOREFRONT_STATUS_API || 'http://ebt-api:4000/api/v1', `https://${hostname}/api/v1`];
  for (const base of bases) {
    try {
      const res = await fetch(`${base}/tenant/storefront-status?slug=${encodeURIComponent(slug)}`, {
        signal: AbortSignal.timeout(1500),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      offline = ((await res.json()) as { offline?: boolean }).offline === true;
      break;
    } catch {
      // Sin respuesta: se prueba la otra; si ninguna, se conserva lo último sabido (abierta por omisión).
    }
  }
  offlineCache.set(slug, { offline, at: Date.now() });
  return offline;
}

const OFFLINE_HTML = `<!DOCTYPE html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sitio no disponible</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f7f9;color:#111}main{max-width:28rem;padding:2rem;text-align:center}h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:0;color:#555;line-height:1.5}</style></head><body><main><h1>Este sitio ya no está disponible</h1><p>La venta de boletos de este evento terminó. Si tienes dudas sobre tu compra, escribe a quien organizó el evento.</p></main></body></html>`;

export async function middleware(req: NextRequest) {
  const host = readHost(req);
  const parsed = parseExperienceHost(host);

  if (isLocalDev(parsed.hostname)) {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-ebt-surface', 'event_storefront');
    // En local se puede probar una tienda concreta (p. ej. una armada desde su ficha) con LOCAL_TENANT_SLUG.
    requestHeaders.set('x-ebt-tenant', process.env.LOCAL_TENANT_SLUG ?? '');
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Apex / platform_admin may land here before Traefik cutover — pass through.
  if (parsed.surface === 'unknown') {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (parsed.surface === 'event_storefront' && parsed.tenantSlug) {
    if (await storefrontOffline(parsed.hostname, parsed.tenantSlug)) {
      return new NextResponse(OFFLINE_HTML, {
        status: 410,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-ebt-surface', parsed.surface);
  requestHeaders.set('x-ebt-tenant', parsed.tenantSlug ?? '');

  return NextResponse.next({ request: { headers: requestHeaders } });
}

// `auto-banco/` va fuera (24-12-2026): el optimizador de Next pide esas fotos por dentro, sin dominio, y aquí un dominio
// desconocido es 404; en el servidor todas las fotos del banco salían rotas (en local no, porque el dominio es localhost).
export const config = {
  matcher: ['/((?!_next/static|_next/image|auto-banco/|favicon.ico).*)'],
};
