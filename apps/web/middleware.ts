import { NextResponse, type NextRequest } from 'next/server';
import { parseExperienceHost } from '@boletera/shared';

function readHost(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-host');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.headers.get('host') ?? '';
}

function isLocalDev(hostname: string): boolean {
  const host = hostname.split(':')[0]!.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

export function middleware(req: NextRequest) {
  const host = readHost(req);
  const parsed = parseExperienceHost(host);

  if (isLocalDev(parsed.hostname)) {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-ebt-surface', 'event_storefront');
    requestHeaders.set('x-ebt-tenant', '');
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Apex / platform_admin may land here before Traefik cutover — pass through.
  if (parsed.surface === 'unknown') {
    return new NextResponse('Not Found', { status: 404 });
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-ebt-surface', parsed.surface);
  requestHeaders.set('x-ebt-tenant', parsed.tenantSlug ?? '');

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
