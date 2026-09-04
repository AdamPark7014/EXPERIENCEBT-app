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

  // Belt-and-suspenders: parser maps admin-preview → platform_admin; also allow by hostname prefix.
  if (
    parsed.hostname.toLowerCase().startsWith('admin-preview.') ||
    parsed.surface === 'event_manager' ||
    parsed.surface === 'platform_admin' ||
    parsed.surface === 'legacy_pumpkin' ||
    parsed.surface === 'legacy_demo' ||
    parsed.surface === 'legacy_panel'
  ) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (parsed.surface === 'event_boxoffice') {
    if (parsed.root && parsed.tenantSlug) {
      return NextResponse.redirect(
        `https://taquilla.${parsed.tenantSlug}.${parsed.root}${req.nextUrl.pathname}${req.nextUrl.search}`,
        302,
      );
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (parsed.surface === 'event_storefront') {
    if (parsed.root && parsed.tenantSlug) {
      return NextResponse.redirect(
        `https://${parsed.tenantSlug}.${parsed.root}${req.nextUrl.pathname}${req.nextUrl.search}`,
        302,
      );
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  return new NextResponse('Not Found', { status: 404 });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
