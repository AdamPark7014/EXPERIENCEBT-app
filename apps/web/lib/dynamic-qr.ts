/**
 * QR dinámico de boletos (qr-v2, Adam 19-12-2026: «boletos de QR dinámico»). Receta de la API, probada en
 * packages/crypto/src/index.test.ts («coincide con la receta documentada para WebCrypto»):
 *   w   = floor(ahora_servidor / (rotationSeconds · 1000))
 *   sig = hex(HMAC-SHA256(llave = UTF-8 de `key`, mensaje = `${ticketId}:${eventId}:${w}`))[0..32]
 *   QR  = JSON.stringify({ t: ticketId, e: eventId, s: sig, v: 2 })  (en ese orden)
 */
export type OrderPasses = {
  publicId: string;
  eventTitle?: string;
  startsAt?: string;
  rotationSeconds: number;
  serverTime: number;
  algorithm: string;
  passes: {
    ticketId: string;
    eventId: string;
    key: string;
    status: string;
    section?: string | null;
    row?: string | null;
    seatNumber?: string | null;
  }[];
};

/** `GET /tickets/transfer/received-passes`: los boletos que otras personas pasaron a esta cuenta. */
export type ReceivedPasses = Pick<OrderPasses, 'rotationSeconds' | 'serverTime' | 'algorithm'> & {
  tickets: {
    transferId: string;
    event: { id: string; title: string; status?: string; startsAt?: string; endsAt?: string | null; venue?: { name?: string | null; city?: string | null } | null };
    pass: OrderPasses['passes'][number];
  }[];
};

export type ReceivedGroup = { event: ReceivedPasses['tickets'][number]['event']; passes: OrderPasses };

/** Un bloque por evento, del más próximo al más lejano. */
export function groupReceived(data: ReceivedPasses): ReceivedGroup[] {
  const byEvent = new Map<string, ReceivedGroup>();
  for (const t of data.tickets ?? []) {
    const g = byEvent.get(t.event.id);
    if (g) g.passes.passes.push(t.pass);
    else
      byEvent.set(t.event.id, {
        event: t.event,
        passes: {
          publicId: `TR-${t.transferId}`,
          eventTitle: t.event.title,
          startsAt: t.event.startsAt,
          rotationSeconds: data.rotationSeconds,
          serverTime: data.serverTime,
          algorithm: data.algorithm,
          passes: [t.pass],
        },
      });
  }
  return [...byEvent.values()].sort(
    (a, b) => new Date(a.event.startsAt ?? 0).getTime() - new Date(b.event.startsAt ?? 0).getTime(),
  );
}

const enc = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(key: string): Promise<CryptoKey> {
  let k = keyCache.get(key);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    keyCache.set(key, k);
  }
  return k;
}

export function rotationWindow(nowMs: number, rotationSeconds: number): number {
  return Math.floor(nowMs / (rotationSeconds * 1000));
}

export async function dynamicQrPayload(
  pass: { ticketId: string; eventId: string; key: string },
  window: number,
): Promise<string> {
  const k = await hmacKey(pass.key);
  const mac = await crypto.subtle.sign('HMAC', k, enc.encode(`${pass.ticketId}:${pass.eventId}:${window}`));
  const hex = Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('');
  return JSON.stringify({ t: pass.ticketId, e: pass.eventId, s: hex.slice(0, 32), v: 2 });
}

const CACHE_PREFIX = 'ebt.pases.';

/** Copia local para que los pases abran sin señal en la puerta. */
export function readCachedPasses(publicId: string): OrderPasses | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + publicId);
    return raw ? (JSON.parse(raw) as OrderPasses) : null;
  } catch {
    return null;
  }
}

export function writeCachedPasses(publicId: string, data: OrderPasses): void {
  try {
    localStorage.setItem(CACHE_PREFIX + publicId, JSON.stringify(data));
  } catch {
    /* sin espacio o modo privado: sigue funcionando en línea */
  }
}
