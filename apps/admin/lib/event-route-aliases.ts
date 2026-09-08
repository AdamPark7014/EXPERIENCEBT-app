/**
 * Event workspace path aliases (ES → EN canon).
 *
 * Canon segments: sales, box-office, access, channels, users, analytics,
 * public-page, settings (see docs/EXPERIENCE-WEB-IA.md).
 *
 * Flat GLOBAL routes (`/orders`, `/channels`, `/sales`, `/scanner`, `/access/*`)
 * stay as-is until an eventId is known — do not nest-redirect them here.
 * Host `acceso.*` keeps flat `/access` + `/scanner` (jail); this map only
 * rewrites under `/events/:eventId/…`.
 */

/** Legacy ES first path segment under `/events/:eventId` → EN canon. */
export const EVENT_WORKSPACE_ES_TO_EN: Readonly<Record<string, string>> = {
  ventas: 'sales',
  taquillas: 'box-office',
  accesos: 'access',
  usuarios: 'users',
  'pagina-publica': 'public-page',
  configuracion: 'settings',
};

const EVENT_ES_SEGMENT_RE = new RegExp(
  `^/events/([^/]+)/(${Object.keys(EVENT_WORKSPACE_ES_TO_EN)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(/.*)?$`,
);

/**
 * If pathname is `/events/:eventId/{es}…`, return EN pathname; else null.
 * Preserves trailing subpath and does not touch flat `/access` or `/orders`.
 */
export function resolveEventWorkspaceEsAlias(pathname: string): string | null {
  const match = EVENT_ES_SEGMENT_RE.exec(pathname);
  if (!match) return null;
  const eventId = match[1]!;
  const esSegment = match[2]!;
  const rest = match[3] ?? '';
  const en = EVENT_WORKSPACE_ES_TO_EN[esSegment];
  if (!en) return null;
  return `/events/${eventId}/${en}${rest}`;
}
