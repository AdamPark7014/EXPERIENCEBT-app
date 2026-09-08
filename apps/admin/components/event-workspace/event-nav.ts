import type { IconName } from '@/components/shell/icons';

export type EventWorkspaceSectionId =
  | 'overview'
  | 'ventas'
  | 'taquillas'
  | 'accesos'
  | 'usuarios'
  | 'pagina-publica'
  | 'configuracion'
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

/** Event-level nav for the dual-chrome workspace (Phase 3). */
export const EVENT_WORKSPACE_NAV: readonly EventNavItem[] = [
  {
    id: 'overview',
    segment: '',
    label: 'Overview',
    icon: 'home',
    blurb: 'Estado, fechas e inventario del evento.',
    permission: 'event:read',
  },
  {
    id: 'ventas',
    segment: 'ventas',
    label: 'Ventas',
    icon: 'orders',
    blurb: 'Órdenes de este evento.',
    permission: 'order:read',
  },
  {
    id: 'taquillas',
    segment: 'taquillas',
    label: 'Taquillas',
    icon: 'channels',
    blurb: 'Salud y asignación de canales.',
    permission: 'event:read',
  },
  {
    id: 'accesos',
    segment: 'accesos',
    label: 'Accesos',
    icon: 'scanner',
    blurb: 'Escaneos y aforo de puerta.',
    anyOf: ['ticket:scan', 'access:manage', 'analytics:read'],
  },
  {
    id: 'usuarios',
    segment: 'usuarios',
    label: 'Usuarios',
    icon: 'team',
    blurb: 'Equipo con alcance a este evento.',
    permission: 'role:write',
  },
  {
    id: 'pagina-publica',
    segment: 'pagina-publica',
    label: 'Página pública',
    icon: 'external',
    blurb: 'Storefront del tenant embebido.',
    permission: 'event:read',
  },
  {
    id: 'configuracion',
    segment: 'configuracion',
    label: 'Configuración',
    icon: 'payments',
    blurb: 'Publicar, precios y centro de mando.',
    anyOf: ['event:read', 'event:write'],
  },
  {
    id: 'hub',
    segment: 'hub',
    label: 'Centro de mando',
    icon: 'analytics',
    blurb: 'Inventario, precios, agenda y marketing.',
    permission: 'event:read',
  },
];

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
  const segment = parsed.section.split('/')[0] ?? '';
  const match = EVENT_WORKSPACE_NAV.find((item) => item.segment === segment);
  return match?.id ?? 'overview';
}

export const EVENT_SECTION_LABELS: Record<string, string> = {
  ventas: 'Ventas',
  taquillas: 'Taquillas',
  accesos: 'Accesos',
  usuarios: 'Usuarios',
  'pagina-publica': 'Página pública',
  configuracion: 'Configuración',
  hub: 'Centro de mando',
};
