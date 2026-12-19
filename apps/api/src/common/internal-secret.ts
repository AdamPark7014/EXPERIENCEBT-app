import { createHash, timingSafeEqual } from 'crypto';

/**
 * Llave de las llamadas internas (worker → api: tick del programador y
 * conciliación). Comparación en tiempo constante (antes `!==`, que deja medir
 * cuántos caracteres coinciden) y nunca con un valor de ejemplo del repo.
 */
export function internalSecretMatches(given: string | undefined): boolean {
  const expected = process.env.INTERNAL_API_SECRET || process.env.JWT_SECRET;
  if (!expected || expected.length < 32 || /^REPLACE_ME/i.test(expected)) return false;
  if (typeof given !== 'string' || !given) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
