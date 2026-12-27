'use client';

import { usePathname, useRouter } from 'next/navigation';
import { memo, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CommandPalette, type CommandAction } from '@boletera/ui';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import type { EventRow } from '@/lib/platform-api';
import { useEventHub, useVenues, withoutArchived } from '@/lib/queries';
import type { OrderRow } from '@/lib/queries/orders';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import {
  EVENT_MODULE_CMD_LABELS,
  EVENT_MODULE_KEYWORDS,
} from './event-cmd-keywords';
import {
  EVENT_MODE_NAV_GROUPS,
  eventModeHref,
  filterEventModeGroups,
  parseEventWorkspacePath,
  resolveShellNavMode,
} from './event-mode-nav';
import { ModuleIcon } from './ModuleIcon';
import { ShellIcon } from './icons';
import { isSalesRole } from '@/lib/access-ops';
import { flattenNavItems } from './nav-config';
import { useTheme } from './use-theme';

export type CommandPaletteMode = 'all' | 'shortcuts';

type ShellCommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: CommandPaletteMode;
  onToggleCompact: () => void;
};

function ShellCommandPaletteComponent({
  open,
  onOpenChange,
  mode = 'all',
  onToggleCompact,
}: ShellCommandPaletteProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, revokeAll, role, can } = useSession();
  const { cycle, setPreference } = useTheme();
  const { mode: surfaceMode } = useAdminSurface();
  const shellNavMode = resolveShellNavMode(pathname, surfaceMode);
  const eventWorkspace =
    shellNavMode === 'event' ? parseEventWorkspacePath(pathname) : null;
  const eventId = eventWorkspace?.eventId ?? '';
  const canOpenScanner = can('ticket:scan');
  const { data: venues = [] } = useVenues();

  /** Prefer hub title (same cache as workspace) over the org events list. */
  const hubQuery = useEventHub(eventId);
  const currentEventTitle =
    hubQuery.data?.event?.title?.trim() ||
    undefined;

  const eventsQuery = useQuery({
    queryKey: queryKeys.events.list({}),
    queryFn: ({ signal }) => http<EventRow[]>('/admin/events', { signal }),
    enabled: open && mode === 'all',
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list({}),
    queryFn: ({ signal }) => http<OrderRow[]>('/admin/orders', { signal }),
    enabled: open && mode === 'all' && shellNavMode !== 'event',
  });

  const events = withoutArchived(eventsQuery.data ?? []);
  const orders = ordersQuery.data ?? [];

  const resolvedEventTitle =
    currentEventTitle ||
    events.find((event) => event.id === eventId)?.title ||
    undefined;

  const actions = useMemo<CommandAction[]>(() => {
    const go = (href: string) => () => {
      router.push(href);
    };

    const shortcutHelp: CommandAction[] = [
      {
        id: 'help-cmdk',
        label: 'Abrir buscador de comandos',
        description: 'Cmd+K o Ctrl+K en cualquier pantalla',
        group: 'Atajos',
        icon: <ShellIcon name="keyboard" size={16} />,
        shortcut: ['⌘', 'K'],
        onSelect: () => undefined,
      },
      {
        id: 'help-compact',
        label: 'Barra lateral compacta',
        description: 'Tecla [',
        group: 'Atajos',
        icon: <ShellIcon name="panelLeft" size={16} />,
        shortcut: ['['],
        onSelect: onToggleCompact,
      },
      {
        id: 'help-theme',
        label: 'Ciclar tema',
        description: 'Sistema → claro → oscuro',
        group: 'Atajos',
        icon: <ShellIcon name="monitor" size={16} />,
        onSelect: cycle,
      },
      {
        id: 'help-escape',
        label: 'Cerrar paneles',
        description: 'Escape cierra menús, drawers y la paleta',
        group: 'Atajos',
        icon: <ShellIcon name="close" size={16} />,
        shortcut: ['Esc'],
        onSelect: () => undefined,
      },
    ];

    if (mode === 'shortcuts') {
      return shortcutHelp;
    }

    /** EVENT MODE: module jumps ranked first (groupOrder + array order). */
    const eventModuleActions: CommandAction[] =
      eventWorkspace != null
        ? [
            {
              id: 'event-back-list',
              label: 'Todos los eventos',
              description: 'Salir del modo evento',
              group: 'Evento',
              keywords: [
                'global',
                'lista',
                'volver',
                'events',
                'eventos',
                'salir',
              ],
              icon: <ModuleIcon name="events" size={22} />,
              onSelect: go('/events'),
            },
            ...filterEventModeGroups(EVENT_MODE_NAV_GROUPS, can).flatMap(
              (group) =>
                group.items.map((item) => {
                  const href = eventModeHref(
                    eventWorkspace.eventId,
                    item.segment,
                  );
                  const label =
                    EVENT_MODULE_CMD_LABELS[item.id] ?? item.label;
                  const moduleKeywords = EVENT_MODULE_KEYWORDS[item.id] ?? [];
                  return {
                    id: `event-mod-${item.id}`,
                    label,
                    description: resolvedEventTitle
                      ? `${resolvedEventTitle} · ${group.label}`
                      : group.label,
                    group: 'Evento',
                    keywords: [
                      ...moduleKeywords,
                      group.label,
                      item.segment,
                      ...(item.aliases ?? []),
                      ...(item.blurb ? [item.blurb] : []),
                      ...(resolvedEventTitle ? [resolvedEventTitle] : []),
                    ],
                    icon: <ModuleIcon name={item.icon} size={22} />,
                    onSelect: go(href),
                  } satisfies CommandAction;
                }),
            ),
          ]
        : [];

    const navActions: CommandAction[] =
      shellNavMode === 'event'
        ? []
        : flattenNavItems(surfaceMode, role).map((item) => ({
            id: `nav-${item.id}`,
            label: item.label,
            description: item.href,
            group: 'Navegación',
            keywords: item.keywords,
            icon: <ModuleIcon name={item.icon} size={22} />,
            onSelect: go(item.href),
          }));

    const actionItems: CommandAction[] = [
      ...(isSalesRole(role)
        ? [
            {
              id: 'action-orders',
              label: 'Revisar compras',
              group: 'Acciones',
              keywords: ['pedidos', 'sales', 'ventas', 'orders'],
              icon: <ModuleIcon name="orders" size={22} />,
              onSelect: go(
                eventWorkspace
                  ? eventModeHref(eventWorkspace.eventId, 'sales')
                  : '/orders',
              ),
            } satisfies CommandAction,
          ]
        : []),
      ...(canOpenScanner
        ? [
            {
              id: 'action-scanner',
              label: 'Abrir escáner',
              group: 'Acciones',
              keywords: [
                'check-in',
                'entrada',
                'access',
                'accesos',
                'scanner',
              ],
              icon: <ModuleIcon name="scanner" size={22} />,
              onSelect: go(
                eventWorkspace
                  ? eventModeHref(eventWorkspace.eventId, 'access')
                  : '/scanner',
              ),
            } satisfies CommandAction,
          ]
        : [
            {
              id: 'action-access-reports',
              label: 'Informes de acceso',
              group: 'Acciones',
              keywords: ['csv', 'entradas', 'acceso', 'access', 'accesos'],
              icon: <ModuleIcon name="reports" size={22} />,
              onSelect: go('/access/reports'),
            } satisfies CommandAction,
          ]),
      ...(isSalesRole(role)
        ? [
            {
              id: 'action-reports',
              label: 'Ver reportes',
              group: 'Acciones',
              keywords: ['analytics', 'analítica', 'métricas', 'reportes'],
              icon: <ModuleIcon name="analytics" size={22} />,
              onSelect: go(
                eventWorkspace
                  ? eventModeHref(eventWorkspace.eventId, '')
                  : '/reports',
              ),
            } satisfies CommandAction,
          ]
        : []),
      {
        id: 'action-toggle-compact',
        label: 'Alternar barra compacta',
        description: 'Mostrar solo iconos en la navegación',
        group: 'Acciones',
        keywords: ['sidebar', 'compacto', 'colapsar'],
        icon: <ShellIcon name="panelLeft" size={16} />,
        shortcut: ['['],
        onSelect: onToggleCompact,
      },
      {
        id: 'action-theme-cycle',
        label: 'Cambiar tema',
        description: 'Ciclar sistema → claro → oscuro',
        group: 'Acciones',
        keywords: ['oscuro', 'claro', 'dark', 'light'],
        icon: <ShellIcon name="sun" size={16} />,
        onSelect: cycle,
      },
      {
        id: 'action-theme-light',
        label: 'Usar tema claro',
        group: 'Acciones',
        icon: <ShellIcon name="sun" size={16} />,
        onSelect: () => setPreference('light'),
      },
      {
        id: 'action-theme-dark',
        label: 'Usar tema oscuro',
        group: 'Acciones',
        icon: <ShellIcon name="moon" size={16} />,
        onSelect: () => setPreference('dark'),
      },
      {
        id: 'action-signout',
        label: 'Cerrar sesión',
        group: 'Cuenta',
        keywords: ['logout', 'salir'],
        icon: <ShellIcon name="logout" size={16} />,
        onSelect: () => {
          void signOut().finally(() => router.push('/login'));
        },
      },
      {
        id: 'action-revoke-all',
        label: 'Cerrar todas las sesiones',
        description: 'Revoca tokens en todos los dispositivos',
        group: 'Cuenta',
        keywords: ['revoke', 'seguridad'],
        icon: <ShellIcon name="close" size={16} />,
        onSelect: () => {
          void revokeAll().finally(() => router.push('/login'));
        },
      },
    ];

    const venueActions: CommandAction[] =
      shellNavMode === 'event'
        ? []
        : venues.flatMap((venue) => [
            {
              id: `venue-3d-${venue.id}`,
              label: `${venue.name} — Estudio 3D`,
              description: 'Abrir estudio 3D',
              group: 'Venues',
              keywords: [venue.name, venue.slug, '3d', 'estudio'],
              icon: <ModuleIcon name="mapPin" size={22} />,
              onSelect: go(`/venues/${venue.id}/3d?studio=1`),
            },
            {
              id: `venue-map-${venue.id}`,
              label: `${venue.name} — Vista planta`,
              description: 'Abrir mapa en planta',
              group: 'Venues',
              keywords: [venue.name, venue.slug, 'planta', 'mapa'],
              icon: <ModuleIcon name="mapPin" size={22} />,
              onSelect: go(`/venues/${venue.id}/map`),
            },
          ]);

    const eventListStatus: CommandAction[] = [];
    if (eventsQuery.isPending) {
      eventListStatus.push({
        id: 'events-loading',
        label: 'Cargando eventos…',
        description: 'Sin datos inventados mientras llega la lista',
        group: 'Eventos',
        icon: <ModuleIcon name="events" size={22} />,
        onSelect: () => undefined,
      });
    } else if (eventsQuery.isError) {
      eventListStatus.push({
        id: 'events-error',
        label: 'No se pudieron cargar los eventos',
        description: 'Elige para reintentar',
        group: 'Eventos',
        keywords: ['error', 'reintentar', 'retry'],
        icon: <ModuleIcon name="events" size={22} />,
        onSelect: () => {
          void eventsQuery.refetch();
        },
      });
    } else if (events.length === 0) {
      eventListStatus.push({
        id: 'events-empty',
        label: 'No hay eventos',
        description: 'La organización aún no tiene eventos',
        group: 'Eventos',
        icon: <ModuleIcon name="events" size={22} />,
        onSelect: () => undefined,
      });
    }

    const sortedEvents = [...events].sort((a, b) => {
      if (eventId && a.id === eventId) return -1;
      if (eventId && b.id === eventId) return 1;
      return a.title.localeCompare(b.title, 'es');
    });

    const eventActions: CommandAction[] = sortedEvents
      .slice(0, 40)
      .map((event) => {
        const isCurrent = event.id === eventId;
        const title =
          isCurrent && resolvedEventTitle ? resolvedEventTitle : event.title;
        return {
          id: `event-${event.id}`,
          label: isCurrent ? `${title} (actual)` : title,
          description: event.venue?.name
            ? `${event.venue.name} · ${event.status}`
            : event.status,
          group: 'Eventos',
          keywords: [
            event.slug,
            event.status,
            event.title,
            ...(isCurrent && resolvedEventTitle ? [resolvedEventTitle] : []),
            ...(isCurrent ? ['actual', 'current', 'este evento'] : []),
          ],
          icon: <ModuleIcon name="events" size={22} />,
          onSelect: go(`/events/${event.id}`),
        } satisfies CommandAction;
      });

    const orderListStatus: CommandAction[] = [];
    if (shellNavMode !== 'event') {
      if (ordersQuery.isPending) {
        orderListStatus.push({
          id: 'orders-loading',
          label: 'Cargando compras…',
          group: 'Ventas',
          icon: <ModuleIcon name="orders" size={22} />,
          onSelect: () => undefined,
        });
      } else if (ordersQuery.isError) {
        orderListStatus.push({
          id: 'orders-error',
          label: 'No se pudieron cargar las compras',
          description: 'Elige para reintentar',
          group: 'Ventas',
          keywords: ['error', 'reintentar', 'retry'],
          icon: <ModuleIcon name="orders" size={22} />,
          onSelect: () => {
            void ordersQuery.refetch();
          },
        });
      } else if (orders.length === 0) {
        orderListStatus.push({
          id: 'orders-empty',
          label: 'No hay compras recientes',
          group: 'Ventas',
          icon: <ModuleIcon name="orders" size={22} />,
          onSelect: () => undefined,
        });
      }
    }

    const orderActions: CommandAction[] =
      shellNavMode === 'event'
        ? []
        : orders.slice(0, 30).map((order) => ({
            id: `order-${order.id}`,
            label: order.publicId || `Orden · ${order.buyerName}`,
            description: `${order.buyerName} · ${order.event.title}`,
            group: 'Ventas',
            keywords: [
              order.buyerEmail,
              order.buyerName,
              order.status,
              order.publicId,
            ],
            icon: <ModuleIcon name="orders" size={22} />,
            onSelect: go(`/orders/${order.id}`),
          }));

    return [
      ...eventModuleActions,
      ...navActions,
      ...actionItems,
      ...shortcutHelp,
      ...venueActions,
      ...eventListStatus,
      ...eventActions,
      ...orderListStatus,
      ...orderActions,
    ];
  }, [
    can,
    canOpenScanner,
    cycle,
    eventId,
    eventWorkspace,
    events,
    eventsQuery.isError,
    eventsQuery.isPending,
    eventsQuery.refetch,
    mode,
    onToggleCompact,
    orders,
    ordersQuery.isError,
    ordersQuery.isPending,
    ordersQuery.refetch,
    resolvedEventTitle,
    revokeAll,
    role,
    router,
    setPreference,
    shellNavMode,
    signOut,
    surfaceMode,
    venues,
  ]);

  const placeholder = (() => {
    if (mode === 'shortcuts') return 'Atajos de teclado…';
    if (shellNavMode === 'event') {
      if (hubQuery.isPending && !resolvedEventTitle) {
        return 'Cargando evento…';
      }
      if (hubQuery.isError && !resolvedEventTitle) {
        return 'Evento sin título (error de hub) — busca módulos…';
      }
      return resolvedEventTitle
        ? `Buscar en ${resolvedEventTitle}…`
        : 'Buscar módulos del evento…';
    }
    if (eventsQuery.isPending) return 'Cargando eventos…';
    if (eventsQuery.isError) return 'Error al cargar eventos — busca igual…';
    return 'Buscar módulos, acciones, eventos, compras…';
  })();

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      actions={actions}
      placeholder={placeholder}
      emptyMessage="Sin coincidencias. Prueba con otro término."
      groupOrder={[
        'Evento',
        'Acciones',
        'Navegación',
        'Eventos',
        'Ventas',
        'Venues',
        'Atajos',
        'Cuenta',
      ]}
    />
  );
}

export const ShellCommandPalette = memo(ShellCommandPaletteComponent);
