import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Turnos y pases firmados (HMAC-SHA256), sin estado en el cliente que se pueda falsificar.
 *
 *   turno: { k: 't', e: eventId, s: número de turno, i: emitido (ms) }
 *   pase:  { k: 'p', e: eventId, s: número de turno, x: vence (ms) }
 */
export type QueueTicket = { k: 't'; e: string; s: number; i: number };
export type QueuePass = { k: 'p'; e: string; s: number; x: number };

function secret(): string {
  const s = process.env.QUEUE_SECRET || process.env.JWT_SECRET;
  if (!s) throw new Error('Falta QUEUE_SECRET o JWT_SECRET para firmar la fila virtual.');
  return s;
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

export function signQueueToken(payload: QueueTicket | QueuePass, key = secret()): string {
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const sig = b64url(createHmac('sha256', key).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyQueueToken<T extends QueueTicket | QueuePass>(
  token: string | undefined | null,
  kind: T['k'],
  key = secret(),
): T | null {
  if (!token || typeof token !== 'string' || token.length > 512) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', key).update(body).digest();
  const given = fromB64url(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(fromB64url(body).toString('utf8')) as T;
    if (payload?.k !== kind || typeof payload.e !== 'string' || !Number.isInteger(payload.s)) return null;
    return payload;
  } catch {
    return null;
  }
}
