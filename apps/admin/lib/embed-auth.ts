/** Paths served same-origin under panel.experiencebt via nginx → Nest. */
export function isPanelAccessEmbedPath(pathname: string): boolean {
  return (
    pathname === '/embed' ||
    pathname.startsWith('/embed/') ||
    pathname === '/scanner' ||
    pathname.startsWith('/scanner/') ||
    pathname === '/access-zones' ||
    pathname.startsWith('/access-zones/') ||
    pathname === '/access' ||
    pathname.startsWith('/access/')
  );
}

/** Nest login under /embed/login avoids Flask /login on panel.experiencebt. */
export function nestEmbedLoginHref(nextPath?: string | null): string {
  const base = '/embed/login';
  if (!nextPath) return base;
  if (!nextPath.startsWith('/') || nextPath.startsWith('//')) return base;
  if (nextPath.startsWith('/login') || nextPath.startsWith('/embed/login')) {
    return base;
  }
  return `${base}?next=${encodeURIComponent(nextPath)}`;
}

export function shouldUseEmbedLogin(
  pathname: string,
  search?: string | URLSearchParams | null,
): boolean {
  if (pathname.startsWith('/embed')) return true;
  const params =
    typeof search === 'string'
      ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
      : search ?? null;
  if (params?.get('embed') === '1') return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.startsWith('panel.') && isPanelAccessEmbedPath(pathname)) {
      return true;
    }
  }
  return false;
}
