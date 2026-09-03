import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/** Cryptographically random confirmation token (32 bytes → 64 hex chars). */
export function createConfirmationToken(): string {
  return randomBytes(32).toString('hex');
}

/** SHA-256 hex digest for storing tokens at rest. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Constant-time equality for equal-length strings.
 * Returns false if lengths differ (avoids throwing from timingSafeEqual).
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/** Compare a raw token to a stored SHA-256 hex hash. */
export function verifyTokenHash(token: string, storedHash: string): boolean {
  return safeEqual(hashToken(token), storedHash);
}
