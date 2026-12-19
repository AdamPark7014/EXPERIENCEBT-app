import type { IconName } from './icons';
import {
  isEventWorkspacePath,
  parseEventWorkspacePath,
} from '@/components/event-workspace/event-nav';
import type { AdminSurfaceMode } from '@/lib/admin-surface';

/**
 * Canonical EVENT MODE sections (EN path segments per EXPERIENCE-WEB-IA.md).
 * UI labels stay Spanish. ES aliases keep active-state while Agent 4 migrates.
 */
export type EventModeSectionId =
  | 'overview'
  | 'sales'
  | 'box-office'
  | 'access'
  | 'channels'
  | 'users'
  | 'analytics'
  | 'public-page'
  | 'settings';

export type EventModeNavItem = {
  id: EventModeSectionId;
  /** Canonical path segment under `/events/:eventId` (empty = overview). */
  segment: string;
  /** Legacy ES (or hub) segments that still highlight this item. */
  aliases?: readonly string[];
  label: string;
  icon: IconName;
  blurb?: string;
  permission?: string;
  anyOf?: readonly string[];
};

export type EventModeNavGroup = {
  id: string;
  label: string;
  items: readonly EventModeNavItem[];
};

/** Shell chrome for EVENT MODE — domains, not a flat infinite list. */
export const EVENT_MODE_NAV_GROUPS: readonly EventModeNavGroup[] = [
  {
    id: 'operation',
    label: 'Operación',
    items: [
      {
        id: 'overview',
        segment: '',
        label: 'Overview',
        icon: 'home',
        blurb: 'Estado, fechas e inventario del evento.',
        permission: 'event:read',
      },
      {
        id: 'sales',
        segment: 'sales',
        aliases: ['ventas'],
        label: 'Ventas',
        icon: 'orders',
        blurb: 'Órdenes de este evento.',
        permission: 'order:read',
      },
      {
        id: 'box-office',
        segment: 'box-office',
        aliases: ['taquillas'],
        label: 'Taquillas',
        icon: 'channels',
        blurb: 'Salud de canales y enlace a POS.',
        permission: 'event:read',
      },
      {
        id: 'access',
        segment: 'access',
        aliases: ['accesos'],
        label: 'Accesos',
        icon: 'scanner',
        blurb: 'Puerta, escaneos y aforo.',
        anyOf: ['ticket:scan', 'access:manage', 'analytics:read'],
      },
    ],
  },
  {
    id: 'management',
    label: 'Gestión',
    items: [
      {
        id: 'channels',
        segment: 'channels',
        label: 'Canales',
        icon: 'channels',
        blurb: 'Web, taquilla y asignaciones del evento.',
        permission: 'event:read',
      },
      {
        id: 'users',
        segment: 'users',
        aliases: ['usuarios'],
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
        blurb: 'Métricas y ritmo de venta del evento.',
        permission: 'event:read',
      },
      {
        id: 'public-page',
        segment: 'public-page',
        aliases: ['pagina-publica'],
        label: 'Página de venta',
        icon: 'external',
        blurb: 'Storefront / landing del evento.',
        permission: 'event:read',
      },
    ],
  },
  {
    id: 'configuration',
    label: 'Configuración',
    items: [
      {
        id: 'settings',
        segment: 'settings',
        aliases: ['configuracion'],
        label: 'Configuración',
        icon: 'payments',
        blurb: 'Publicar, precios e inventario.',
        anyOf: ['event:read', 'event:write'],
      },
    ],
  },
];

export function eventModeHref(eventId: string, segment = ''): string {
  const base = `/events/${eventId}`;
  return segment ? `${base}/${segment}` : base;
}

export function flattenEventModeItems(
  groups: readonly EventModeNavGroup[] = EVENT_MODE_NAV_GROUPS,
): EventModeNavItem[] {
  return groups.flatMap((group) => [...group.items]);
}

export function filterEventModeGroups(
  groups: readonly EventModeNavGroup[],
  can: (permission: string) => boolean,
): EventModeNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.anyOf?.length) return item.anyOf.some((p) => can(p));
        if (item.permission) return can(item.permission);
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);
}

function segmentMatchesItem(segment: string, item: EventModeNavItem): boolean {
  if (item.segment === segment) return true;
  return Boolean(item.aliases?.includes(segment));
}

export function activeEventModeSection(
  pathname: string,
  eventId: string,
): EventModeSectionId {
  const parsed = parseEventWorkspacePath(pathname);
  if (!parsed || parsed.eventId !== eventId) return 'overview';
  const segment = parsed.section.split('/')[0] ?? '';
  const match = flattenEventModeItems().find((item) =>
    segmentMatchesItem(segment, item),
  );
  return match?.id ?? 'overview';
}

export function isEventModeNavItemActive(
  pathname: string,
  eventId: string,
  item: EventModeNavItem,
): boolean {
  return activeEventModeSection(pathname, eventId) === item.id;
}

/**
 * GLOBAL vs EVENT chrome mode.
 * Access host keeps its jail nav even if a nested event URL appears.
 */
export function resolveShellNavMode(
  pathname: string,
  surfaceMode: AdminSurfaceMode,
): 'global' | 'event' {
  // 13-12-2026: el menú lateral ya no cambia al entrar a un evento. Las
  // secciones del evento son las pestañas de su propia página; el lateral se
  // queda con los mismos módulos de siempre (Adam: «pocos módulos»).
  void pathname;
  void surfaceMode;
  return 'global';
}

export { parseEventWorkspacePath, isEventWorkspacePath };
