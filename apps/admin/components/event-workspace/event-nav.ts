import type { IconName } from '@/components/shell/icons';

/** Canon IA segments (EN). UI labels remain Spanish. */
export type EventWorkspaceSectionId =
  | 'overview'
  | 'sales'
  | 'box-office'
  | 'access'
  | 'channels'
  | 'users'
  | 'analytics'
  | 'public-page'
  | 'settings'
  | 'hub';

export type EventNavItem = {
  id: EventWorkspaceSectionId;
  /** Path segment under `/events/[eventId]`; empty = overview. */
  segment: string;
  label: string;
  icon: IconName;
  blurb: string;
  /**
   * If set, item is shown only when `session.can(permission)` is true.
   * Omit to always show (when the user reached the workspace).
   */
  permission?: string;
  /** Any of these permissions unlocks the item. */
  anyOf?: readonly string[];
};

/** Event-level nav for EVENT MODE (IA §3.2 / §5). */
export const EVENT_WORKSPACE_NAV: readonly EventNavItem[] = [
  {
    id: 'overview',
    segment: '',
    label: 'Overview',
    icon: 'home',
    blurb: 'Centro de control: estado, inventario y accesos.',
    permission: 'event:read',
  },
  {
    id: 'sales',
    segment: 'sales',
    label: 'Ventas',
    icon: 'orders',
    blurb: 'Órdenes de este evento.',
    permission: 'order:read',
  },
  {
    id: 'box-office',
    segment: 'box-office',
    label: 'Taquillas',
    icon: 'channels',
    blurb: 'Salud de taquilla y canales de venta presencial.',
    permission: 'event:read',
  },
  {
    id: 'access',
    segment: 'access',
    label: 'Accesos',
    icon: 'scanner',
    blurb: 'Escaneos y aforo de puerta.',
    anyOf: ['ticket:scan', 'access:manage', 'analytics:read'],
  },
  {
    id: 'channels',
    segment: 'channels',
    label: 'Canales',
    icon: 'channels',
    blurb: 'Desglose y salud multi-canal.',
    permission: 'event:read',
  },
  {
    id: 'users',
    segment: 'users',
    label: 'Usuarios',
    icon: 'team',
    blurb: 'Equipo con alcance a este evento.',
    permission: 'role:write',
  },
  {
    id: 'analytics',
    segment: 'analytics',
    label: 'Analítica',
    icon: 'analytics',
    blurb: 'Ritmo de ventas, inventario y aforo.',
    anyOf: ['analytics:read', 'event:read'],
  },
  {
    id: 'public-page',
    segment: 'public-page',
    label: 'Página pública',
    icon: 'external',
    blurb: 'Storefront del tenant embebido.',
    permission: 'event:read',
  },
  {
    id: 'settings',
    segment: 'settings',
    label: 'Configuración',
    icon: 'payments',
    blurb: 'Publicar inventario y atajos de operación.',
    anyOf: ['event:read', 'event:write'],
  },
];

/** Legacy ES segments → EN (Agent 6 / local stubs). */
export const EVENT_SEGMENT_ALIASES: Readonly<Record<string, string>> = {
  ventas: 'sales',
  taquillas: 'box-office',
  accesos: 'access',
  usuarios: 'users',
  'pagina-publica': 'public-page',
  configuracion: 'settings',
};

const RESERVED_EVENT_SEGMENTS = new Set([
  'nuevo',
  'new',
  'series',
  'calendar',
  'calendario',
]);

export function eventWorkspaceHref(eventId: string, segment = ''): string {
  const base = `/events/${eventId}`;
  return segment ? `${base}/${segment}` : base;
}

export function parseEventWorkspacePath(
  pathname: string,
): { eventId: string; section: string } | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'events' || !parts[1]) return null;
  const eventId = parts[1];
  if (RESERVED_EVENT_SEGMENTS.has(eventId)) return null;
  return {
    eventId,
    section: parts.slice(2).join('/'),
  };
}

export function isEventWorkspacePath(pathname: string): boolean {
  return parseEventWorkspacePath(pathname) !== null;
}

export function filterEventNav(
  items: readonly EventNavItem[],
  can: (permission: string) => boolean,
): EventNavItem[] {
  return items.filter((item) => {
    if (item.anyOf?.length) return item.anyOf.some((p) => can(p));
    if (item.permission) return can(item.permission);
    return true;
  });
}

export function activeEventSection(
  pathname: string,
  eventId: string,
): EventWorkspaceSectionId {
  const parsed = parseEventWorkspacePath(pathname);
  if (!parsed || parsed.eventId !== eventId) return 'overview';
  const raw = parsed.section.split('/')[0] ?? '';
  const segment = EVENT_SEGMENT_ALIASES[raw] ?? raw;
  if (segment === 'hub') return 'hub';
  const match = EVENT_WORKSPACE_NAV.find((item) => item.segment === segment);
  return match?.id ?? 'overview';
}

/** Breadcrumb / UI labels for path segments (EN + legacy ES). */
export const EVENT_SECTION_LABELS: Record<string, string> = {
  sales: 'Ventas',
  'box-office': 'Taquillas',
  access: 'Accesos',
  channels: 'Canales',
  users: 'Usuarios',
  analytics: 'Analítica',
  'public-page': 'Página pública',
  settings: 'Configuración',
  hub: 'Centro de mando',
  overview: 'Overview',
  // legacy ES
  ventas: 'Ventas',
  taquillas: 'Taquillas',
  accesos: 'Accesos',
  usuarios: 'Usuarios',
  'pagina-publica': 'Página pública',
  configuracion: 'Configuración',
};
