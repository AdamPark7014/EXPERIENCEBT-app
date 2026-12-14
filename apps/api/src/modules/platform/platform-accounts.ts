import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';

const BCRYPT_ROUNDS = 12;
const RESET_DAYS = 7;

/**
 * Credenciales de una cuenta nueva creada por el equipo de ExperienceBT:
 * contraseña temporal (se muestra una sola vez) + liga para elegir la suya (7 días).
 * Mismo esquema que el alta de clientes (`AdminService.createPlatformClient`).
 */
export async function newAccountSecrets(now = Date.now()) {
  const tempPassword = randomBytes(12).toString('base64url');
  const resetToken = randomBytes(32).toString('hex');
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);
  const resetHash = createHash('sha256').update(resetToken).digest('hex');
  const expiresAt = new Date(now + RESET_DAYS * 24 * 60 * 60 * 1000);
  return { tempPassword, resetToken, passwordHash, resetHash, expiresAt };
}

export function resetPathFor(resetToken: string, email: string): string {
  return `/login/reset?token=${resetToken}&email=${encodeURIComponent(email)}`;
}
