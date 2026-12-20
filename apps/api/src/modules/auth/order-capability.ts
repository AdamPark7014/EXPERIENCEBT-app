import { createHmac, timingSafeEqual } from 'crypto';
import { requireJwtSecret } from './jwt-secret';

/** JWT/claim typ for buyer order access (QR, PDF, detail). */
export const ORDER_CAPABILITY_TYP = 'order_cap' as const;

export type OrderCapabilityClaims = {
  typ: typeof ORDER_CAPABILITY_TYP;
  /** Order publicId */
  pid: string;
  /** Internal order id */
  oid: string;
  /** Issued-at unix seconds */
  iat: number;
  /** Expiry unix seconds */
  exp: number;
};

const DEFAULT_TTL_SEC = 60 * 60 * 24 * 45; // 45 days (covers long event lead times)
const DAY_SEC = 86_400;
/** Tope duro: una fecha de evento mal capturada (año 2099) no da una llave eterna. */
const MAX_TTL_SEC = DAY_SEC * 400;

/**
 * Vida de la llave de una orden: hasta un día después de que termina el evento,
 * nunca menos de 45 días ni más de 400. Sin fechas del evento, 45 días. La usan el enlace del
 * correo (`orderPassesUrl`) y la llave que devuelven `POST /orders` y las lecturas
 * de la orden, para que quien compra meses antes no llegue a la feria con la llave
 * vencida.
 */
export function orderCapabilityTtlSec(
  event?: { endsAt?: Date | string | null; startsAt?: Date | string | null } | null,
  now = Date.now(),
): number {
  const raw = event?.endsAt ?? event?.startsAt;
  const end = raw ? new Date(raw).getTime() : NaN;
  if (!Number.isFinite(end)) return DEFAULT_TTL_SEC;
  return Math.min(MAX_TTL_SEC, Math.max(DEFAULT_TTL_SEC, Math.ceil((end - now) / 1000) + DAY_SEC));
}

function b64url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64urlJson(value: unknown): string {
  return b64url(Buffer.from(JSON.stringify(value), 'utf8'));
}

function fromB64url(s: string): Buffer {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

function signingKey(): Buffer {
  return createHmac('sha256', requireJwtSecret()).update('order-capability-v1').digest();
}

/**
 * Compact HMAC capability token (not a session JWT — no Passport strategy).
 * Buyer presents it as `?token=` on sensitive order GETs.
 */
export function issueOrderCapabilityToken(
  order: { id: string; publicId: string },
  ttlSec = DEFAULT_TTL_SEC,
): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: OrderCapabilityClaims = {
    typ: ORDER_CAPABILITY_TYP,
    pid: order.publicId,
    oid: order.id,
    iat: now,
    exp: now + ttlSec,
  };
  const body = b64urlJson(claims);
  const sig = b64url(createHmac('sha256', signingKey()).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyOrderCapabilityToken(
  token: string | undefined | null,
  expectedPublicId: string,
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  if (!body || !sig) return false;

  let expectedSig: Buffer;
  try {
    expectedSig = createHmac('sha256', signingKey()).update(body).digest();
  } catch {
    return false;
  }

  let gotSig: Buffer;
  try {
    gotSig = fromB64url(sig);
  } catch {
    return false;
  }
  if (gotSig.length !== expectedSig.length || !timingSafeEqual(gotSig, expectedSig)) {
    return false;
  }

  let claims: OrderCapabilityClaims;
  try {
    claims = JSON.parse(fromB64url(body).toString('utf8')) as OrderCapabilityClaims;
  } catch {
    return false;
  }

  if (claims.typ !== ORDER_CAPABILITY_TYP) return false;
  if (claims.pid !== expectedPublicId) return false;
  if (typeof claims.exp !== 'number' || claims.exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  return true;
}
