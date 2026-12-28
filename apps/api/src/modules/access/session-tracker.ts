import { createHash } from 'crypto';
import type { Request } from 'express';
import { ACCESS_COOKIE } from '../auth/cookie-security';

/** Una cuenta por teléfono: su sesión, o la IP si no trae ninguna. */
export function sessionTracker(request: Record<string, unknown>): string {
  const { headers, cookies, ip } = request as unknown as Request;
  const token = headers.authorization ?? (cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE];
  return token ? createHash('sha256').update(token).digest('hex') : (ip ?? '');
}
