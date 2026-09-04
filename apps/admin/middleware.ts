import { NextResponse, type NextRequest } from 'next/server';
import { parseExperienceHost } from '@boletera/shared';

const ACCESS_OPS_PREFIXES = [
  '/scanner',
  '/access-zones',
  '/zones',
  '/validaciones',
  '/dispositivos',
  '/access-control',
] as const;

function readHost(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-host');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.headers.get('host') ?? '';
}

function isLocalDev(hostname: string): boolean {
  const host = hostname.split(':')[0]!.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

function isAccessOpsPath(pathname: string): boolean {
  if (
    ACCESS_OPS_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return true;
  }
  if (pathname === '/access' || pathname.startsWith('/access/')) {
    return !pathname.startsWith('/access/reports');
  }
  return false;
}

/** Best-effort role from legacy cookie JWT (session is usually memory/localStorage). */
function roleFromCookie(req: NextRequest): string | null {
  const token =
    req.cookies.get('boletera_token')?.value ??
    req.cookies.get('token')?.value ??
    null;
  if (!token) return null;
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const json = atob(padded);
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const host = readHost(req);
  const parsed = parseExperienceHost(host);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-ebt-surface', parsed.surface);
  requestHeaders.set('x-ebt-tenant', parsed.tenantSlug ?? '');

  const pathname = req.nextUrl.pathname;
  const role = roleFromCookie(req);
  // manager.terror + manager.demo (event_manager): PROMOTER off ops paths.
  if (
    parsed.surface === 'event_manager' &&
    role?.toUpperCase() === 'PROMOTER' &&
    isAccessOpsPath(pathname)
  ) {
    const url = req.nextUrl.clone();
    url.pathname = '/access/reports';
    url.searchParams.set('notice', 'access-ops-internal');
    return NextResponse.redirect(url, 302);
  }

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
