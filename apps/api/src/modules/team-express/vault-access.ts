/**
 * Candado de la bóveda de accesos (fase 2 del panel del promotor, 16-12-2026).
 *
 * Para ver o cambiar la contraseña de una estación, quien entra vuelve a escribir su propia contraseña y recibe un
 * pase de 10 minutos atado a su usuario y al evento. El pase es un HMAC firmado con la llave del servidor: no se
 * guarda en ningún lado y no sirve para otro evento ni para otra persona. Cada vista y cada cambio queda en el
 * registro de auditoría.
 *
 * Lógica pura, sin base de datos.
 */
import { createHmac, randomInt, timingSafeEqual } from 'crypto';

export const VAULT_MINUTES = 10;
const VAULT_MS = VAULT_MINUTES * 60 * 1000;

/** Quién administra el equipo y abre la bóveda: ExperienceBT y la dirección del cliente. */
export function canManageTeam(level: string): boolean {
  return level === 'ebt' || level === 'direccion';
}

/** Quién ve la lista (sin contraseñas): además, la supervisión de campo. */
export function canSeeTeam(level: string): boolean {
  return canManageTeam(level) || level === 'supervision';
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issueVaultPass(userId: string, eventId: string, secret: string, now = Date.now()): { pass: string; expiresAt: Date } {
  const exp = now + VAULT_MS;
  const payload = `${userId}.${eventId}.${exp}`;
  return { pass: `${exp}.${sign(payload, secret)}`, expiresAt: new Date(exp) };
}

export function checkVaultPass(pass: string | undefined | null, userId: string, eventId: string, secret: string, now = Date.now()): boolean {
  if (!pass || typeof pass !== 'string') return false;
  const [expRaw, mac] = pass.split('.');
  const exp = Number(expRaw);
  if (!mac || !Number.isFinite(exp) || exp <= now || exp > now + VAULT_MS) return false;
  const expected = Buffer.from(sign(`${userId}.${eventId}.${exp}`, secret));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Sin 0/O, 1/l/I: se dicta por teléfono o se copia de una pantalla al teclado de la taquilla.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Contraseña de estación: tres grupos de cuatro («k7rm-2xpd-9hav»), fácil de dictar y con ~59 bits. */
export function stationPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}
