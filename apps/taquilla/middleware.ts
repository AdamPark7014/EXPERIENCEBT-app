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
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-ebt-surface', parsed.surface);
  requestHeaders.set('x-ebt-tenant', parsed.tenantSlug ?? '');

  if (isLocalDev(parsed.hostname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (parsed.surface !== 'event_boxoffice') {
    return new NextResponse('Not Found', { status: 404 });
  }

  // La taquilla es una sola: las ligas viejas taquilla.{cliente}.… llevan a la general.
  if (parsed.tenantSlug && parsed.root) {
    return NextResponse.redirect(
      `https://taquilla.${parsed.root}${req.nextUrl.pathname}${req.nextUrl.search}`,
      308,
    );
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
