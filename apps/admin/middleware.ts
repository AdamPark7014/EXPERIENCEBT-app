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

/**
 * Prefer X-EBT-Public-Host when panel nginx reverse-proxies Nest under
 * panel.experiencebt.com.mx (Traefik still sees Host manager.terror for TLS).
 * panel. → legacy_panel → tenant demo via parseExperienceHost.
 */
function readHost(req: NextRequest): string {
  const publicHost = req.headers.get('x-ebt-public-host');
  if (publicHost) return publicHost.split(',')[0]!.trim();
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

/** Allow Flask panel.experiencebt to iframe Nest access modules (demo tenant). */
function withPanelFrameAncestors(res: NextResponse): NextResponse {
  res.headers.set(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://panel.experiencebt.com.mx https://panel.experiencebt.com",
  );
  // Prefer CSP frame-ancestors; strip legacy DENY if an edge set it.
  res.headers.delete('X-Frame-Options');
  return res;
}

function isEmbeddablePath(pathname: string): boolean {
  if (pathname === '/embed' || pathname.startsWith('/embed/')) return true;
  if (pathname === '/login' || pathname.startsWith('/login/')) return true;
  if (
    pathname === '/scanner' ||
    pathname.startsWith('/scanner/') ||
    pathname === '/access-zones' ||
    pathname.startsWith('/access-zones/') ||
    pathname === '/access/reports' ||
    pathname.startsWith('/access/reports/')
  ) {
    return true;
  }
  return false;
}

export function middleware(req: NextRequest) {
  const host = readHost(req);
  const parsed = parseExperienceHost(host);
  const requestHeaders = new Headers(req.headers);
  // Keep SSR brand/tenant aligned with the browser origin (panel → demo).
  if (req.headers.get('x-ebt-public-host')) {
    requestHeaders.set('x-forwarded-host', host);
  }
  requestHeaders.set('x-ebt-surface', parsed.surface);
  requestHeaders.set('x-ebt-tenant', parsed.tenantSlug ?? '');

  const pathname = req.nextUrl.pathname;
  const isEmbedRoute =
    pathname === '/embed' || pathname.startsWith('/embed/');
  const embedRequested =
    req.nextUrl.searchParams.get('embed') === '1' || isEmbedRoute;
  const role = roleFromCookie(req);
  // manager / admin.{slug} / acceso.{slug}: PROMOTER off ops paths.
  if (
    (parsed.surface === 'event_manager' ||
      parsed.surface === 'event_admin' ||
      parsed.surface === 'event_access') &&
    role?.toUpperCase() === 'PROMOTER' &&
    isAccessOpsPath(pathname)
  ) {
    const url = req.nextUrl.clone();
    url.pathname = '/access/reports';
    url.searchParams.set('notice', 'access-ops-internal');
    if (embedRequested) url.searchParams.set('embed', '1');
    return withPanelFrameAncestors(NextResponse.redirect(url, 302));
  }

  const finish = (res: NextResponse) => {
    if (isEmbedRoute || (embedRequested && isEmbeddablePath(pathname))) {
      return withPanelFrameAncestors(res);
    }
    return res;
  };

  if (isLocalDev(parsed.hostname)) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // Access-only host: land on hub /access when hitting root.
  if (
    parsed.surface === 'event_access' &&
    (pathname === '/' || pathname === '')
  ) {
    const url = req.nextUrl.clone();
    url.pathname = '/access';
    return finish(NextResponse.redirect(url, 302));
  }

  // Access-only host: keep users inside access chrome (except login/static).
  if (parsed.surface === 'event_access') {
    const allowed =
      pathname === '/login' ||
      pathname.startsWith('/login/') ||
      pathname === '/embed' ||
      pathname.startsWith('/embed/') ||
      isAccessOpsPath(pathname) ||
      pathname === '/access/reports' ||
      pathname.startsWith('/access/reports/') ||
      pathname === '/dispositivos' ||
      pathname.startsWith('/dispositivos/') ||
      pathname.startsWith('/_next/') ||
      pathname === '/favicon.ico';
    if (!allowed) {
      const url = req.nextUrl.clone();
      url.pathname = '/access';
      return finish(NextResponse.redirect(url, 302));
    }
  }

  // Belt-and-suspenders: parser maps admin-preview → platform_admin; also allow by hostname prefix.
  if (
    parsed.hostname.toLowerCase().startsWith('admin-preview.') ||
    parsed.surface === 'event_manager' ||
    parsed.surface === 'event_admin' ||
    parsed.surface === 'event_access' ||
    parsed.surface === 'platform_admin' ||
    parsed.surface === 'legacy_pumpkin' ||
    parsed.surface === 'legacy_demo' ||
    parsed.surface === 'legacy_panel'
  ) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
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
