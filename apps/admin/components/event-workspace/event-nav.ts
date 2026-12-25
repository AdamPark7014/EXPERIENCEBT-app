import type { IconName } from '@/components/shell/icons';

/** Canon IA segments (EN). UI labels remain Spanish. */
export type EventWorkspaceSectionId =
  | 'overview'
  | 'conversation'
  | 'team'
  | 'sales'
  | 'access'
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
    label: 'Resumen',
    icon: 'analytics',
    blurb: 'Ventas, zonas, aforo, entradas por día y liquidación.',
    permission: 'event:read',
  },
  {
    // Sin permiso propio: entra quien llegó al evento y la API decide qué carriles e hilos le tocan.
    id: 'conversation',
    segment: 'conversation',
    label: 'Conversación',
    icon: 'chat',
    blurb: 'Un solo lugar por evento; cada quien ve su nivel.',
  },
  {
    // La API decide por nivel: ExperienceBT y la dirección del cliente administran, supervisión solo ve.
    id: 'team',
    segment: 'team',
    label: 'Equipo',
    icon: 'team',
    blurb: 'Estaciones, personas y bóveda de contraseñas.',
    anyOf: ['event:write', 'role:write', 'event:read'],
  },
  {
    id: 'sales',
    segment: 'sales',
    label: 'Órdenes',
    icon: 'orders',
    blurb: 'Cada compra de este evento.',
    permission: 'order:read',
  },
  {
    id: 'hub',
    segment: 'hub',
    label: 'Fechas y precios',
    icon: 'events',
    blurb: 'Horarios de venta, zonas y precio de cada boleto.',
    anyOf: ['event:write', 'price:write'],
  },
  {
    id: 'access',
    segment: 'access',
    label: 'Accesos',
    icon: 'scanner',
    blurb: 'Escaneos en puerta.',
    anyOf: ['ticket:scan', 'access:manage', 'analytics:read'],
  },
  {
    id: 'public-page',
    segment: 'public-page',
    label: 'Página',
    icon: 'external',
    blurb: 'Cómo la ve el público.',
    permission: 'tenant:manage',
  },
  {
    id: 'settings',
    segment: 'settings',
    label: 'Configuración',
    icon: 'platform',
    blurb: 'Reglas de compra, cobros y cortesías.',
    anyOf: ['event:write'],
  },
];

/** Legacy ES segments → EN (Agent 6 / local stubs). */
export const EVENT_SEGMENT_ALIASES: Readonly<Record<string, string>> = {
  ventas: 'sales',
  taquillas: 'team',
  'box-office': 'team',
  users: 'team',
  accesos: 'access',
  usuarios: 'team',
  'pagina-publica': 'public-page',
  configuracion: 'settings',
};

const RESERVED_EVENT_SEGMENTS = new Set([
  'nuevo',
  'alta',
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
  const match = EVENT_WORKSPACE_NAV.find(
    (item) => item.segment === segment,
  );
  return match?.id ?? 'overview';
}

/** Breadcrumb / UI labels for path segments (EN + legacy ES). */
export const EVENT_SECTION_LABELS: Record<string, string> = {
  conversation: 'Conversación',
  team: 'Equipo',
  sales: 'Ventas',
  'box-office': 'Taquillas',
  access: 'Accesos',
  channels: 'Canales',
  users: 'Usuarios',
  analytics: 'Analítica',
  'public-page': 'Página pública',
  settings: 'Configuración',
  hub: 'Fechas y precios',
  overview: 'Resumen',
  // legacy ES
  ventas: 'Ventas',
  taquillas: 'Taquillas',
  accesos: 'Accesos',
  usuarios: 'Usuarios',
  'pagina-publica': 'Página pública',
  configuracion: 'Configuración',
};
