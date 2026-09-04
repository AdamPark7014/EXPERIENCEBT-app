import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

/**
 * Document the incoming Host. Do not redirect.
 *
 * Apex, www, and preview hosts (corporate.experiencebt.com.mx; legacy .com
 * NXDOMAIN) all serve this app. Host-based redirects (http↔https, www↔apex,
 * surface hops) loop behind Traefik/proxies. Routing by Host is Traefik's job,
 * not this middleware.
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
