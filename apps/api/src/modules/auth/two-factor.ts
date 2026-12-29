import { totpCode } from '@boletera/payments';
import { createHash, randomInt, randomBytes, timingSafeEqual } from 'crypto';

/** Verificación en dos pasos: código de 6 números de una app (RFC 6238) o un código de respaldo de un solo uso. */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** Sin 0/O ni 1/I/L: se copian a mano de un papel. */
const BACKUP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const BACKUP_CODES = 8;
const STEP_MS = 30_000;

/** Lo que se guarda cifrado en `User.twoFactorSecret`. */
export type TwoFactorState = {
  secret: string;
  /** Huellas de los códigos de respaldo que quedan. */
  backup: string[];
  /** Último periodo de 30 s aceptado: el mismo código no entra dos veces. */
  lastStep: number;
};

export function newSecret(): string {
  return [...randomBytes(32)].map((byte) => BASE32[byte & 31]).join('');
}

export function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODES }, () => {
    const chars = Array.from({ length: 10 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join('');
    return `${chars.slice(0, 5)}-${chars.slice(5)}`;
  });
}

export function backupHash(code: string): string {
  return createHash('sha256').update(code.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
}

export function otpauthUrl(secret: string, email: string): string {
  const issuer = 'ExperienceBT';
  return `otpauth://totp/${issuer}:${encodeURIComponent(email)}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Estado siguiente si el código vale, o `null` si no. Acepta un periodo de más o de menos por si la hora del
 * teléfono va corrida, y nunca uno ya usado ni anterior.
 */
export function consumeCode(state: TwoFactorState, input: string, now = Date.now()): TwoFactorState | null {
  const digits = input.replace(/\s/g, '');
  if (/^\d{6}$/.test(digits)) {
    const step = Math.floor(now / STEP_MS);
    for (const candidate of [step, step - 1, step + 1]) {
      if (candidate > state.lastStep && same(totpCode(state.secret, { now: candidate * STEP_MS }), digits)) {
        return { ...state, lastStep: candidate };
      }
    }
    return null;
  }
  const hash = backupHash(input);
  const index = state.backup.findIndex((saved) => same(saved, hash));
  return index < 0 ? null : { ...state, backup: state.backup.filter((_, i) => i !== index) };
}
