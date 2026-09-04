import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

/**
 * Document the incoming Host. Do not redirect.
 *
 * Preview host: corporate.experiencebt.com.mx (compose profile `preview`).
 * Apex / www stay on DigitalOcean until phase 9 cutover — Traefik must not
 * point them here. Live root docs use .com.mx (.com NXDOMAIN). Host redirects
 * loop behind proxies; Host routing is Traefik's job, not this middleware.
 */
export function middleware(request: NextRequest) {
  const host = request.headers.get('host') ?? '';
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-experiencebt-host', host);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('x-experiencebt-host', host);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
