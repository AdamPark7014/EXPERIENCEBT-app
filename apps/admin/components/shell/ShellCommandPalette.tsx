'use client';

import { useRouter } from 'next/navigation';
import { memo, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CommandPalette, type CommandAction } from '@boletera/ui';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import type { EventRow } from '@/lib/platform-api';
import { withoutArchived } from '@/lib/queries';
import { eventStatusText } from '@/lib/event-art';
import type { OrderRow } from '@/lib/queries/orders';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import { ModuleIcon } from './ModuleIcon';
import { ShellIcon } from './icons';
import { isGateOnlyRole, isSalesRole } from '@/lib/access-ops';
import { getModules } from './nav-config';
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
  const router = useRouter();
  const { signOut, revokeAll, role } = useSession();
  const { cycle, setPreference } = useTheme();
  const { mode: surfaceMode } = useAdminSurface();
  const eventsQuery = useQuery({
    queryKey: queryKeys.events.list({}),
    queryFn: ({ signal }) => http<EventRow[]>('/admin/events', { signal }),
    enabled: open && mode === 'all' && !isGateOnlyRole(role),
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list({}),
    queryFn: ({ signal }) => http<OrderRow[]>('/admin/orders', { signal }),
    enabled: open && mode === 'all' && isSalesRole(role),
  });

  const events = withoutArchived(eventsQuery.data ?? []);
  const orders = ordersQuery.data ?? [];

  const actions = useMemo<CommandAction[]>(() => {
    const go = (href: string) => () => {
      router.push(href);
    };

    const shortcutHelp: CommandAction[] = [
      {
        id: 'help-cmdk',
        label: 'Abrir el buscador',
        description: 'Ctrl+K en cualquier pantalla',
        group: 'Atajos',
        icon: <ShellIcon name="keyboard" size={16} />,
        shortcut: ['⌘', 'K'],
        onSelect: () => undefined,
      },
      {
        id: 'help-compact',
        label: 'Encoger el menú',
        description: 'Tecla [',
        group: 'Atajos',
        icon: <ShellIcon name="panelLeft" size={16} />,
        shortcut: ['['],
        onSelect: onToggleCompact,
      },
      {
        id: 'help-theme',
        label: 'Cambiar entre claro y oscuro',
        description: 'Sistema, claro u oscuro',
        group: 'Atajos',
        icon: <ShellIcon name="monitor" size={16} />,
        onSelect: cycle,
      },
      {
        id: 'help-escape',
        label: 'Cerrar paneles',
        description: 'Escape cierra menús, ventanas y el buscador',
        group: 'Atajos',
        icon: <ShellIcon name="close" size={16} />,
        shortcut: ['Esc'],
        onSelect: () => undefined,
      },
    ];

    if (mode === 'shortcuts') {
      return shortcutHelp;
    }

    const navActions: CommandAction[] = getModules(surfaceMode, role).map((item) => ({
      id: `nav-${item.id}`,
      label: item.label,
      description: item.blurb,
      group: 'Módulos',
      keywords: item.keywords,
      icon: <ModuleIcon name={item.icon} size={22} />,
      onSelect: go(item.href),
    }));

    const actionItems: CommandAction[] = [
      {
        id: 'action-toggle-compact',
        label: 'Encoger o ampliar el menú',
        description: 'Deja solo los íconos',
        group: 'Acciones',
        keywords: ['sidebar', 'compacto', 'colapsar'],
        icon: <ShellIcon name="panelLeft" size={16} />,
        shortcut: ['['],
        onSelect: onToggleCompact,
      },
      {
        id: 'action-theme-cycle',
        label: 'Cambiar tema',
        description: 'Sistema, claro u oscuro',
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
        description: 'Sale de todos los teléfonos y computadoras',
        group: 'Cuenta',
        keywords: ['revoke', 'seguridad'],
        icon: <ShellIcon name="close" size={16} />,
        onSelect: () => {
          void revokeAll().finally(() => router.push('/login'));
        },
      },
    ];

    const eventListStatus: CommandAction[] = [];
    if (isGateOnlyRole(role)) {
      // La puerta elige su evento en el escáner.
    } else if (eventsQuery.isPending) {
      eventListStatus.push({
        id: 'events-loading',
        label: 'Cargando eventos…',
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
        group: 'Eventos',
        icon: <ModuleIcon name="events" size={22} />,
        onSelect: () => undefined,
      });
    }

    const eventActions: CommandAction[] = [...events]
      .sort((a, b) => a.title.localeCompare(b.title, 'es'))
      .slice(0, 40)
      .map((event) => ({
        id: `event-${event.id}`,
        label: event.title,
        description: [event.venue?.name, eventStatusText(event)].filter(Boolean).join(' · '),
        group: 'Eventos',
        keywords: [event.slug, event.title],
        icon: <ModuleIcon name="events" size={22} />,
        onSelect: go(`/events/${event.id}`),
      }));

    const orderListStatus: CommandAction[] = [];
    if (isSalesRole(role)) {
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

    const orderActions: CommandAction[] = orders.slice(0, 30).map((order) => ({
      id: `order-${order.id}`,
      label: order.buyerName || order.publicId,
      description: `${order.publicId.length > 14 ? order.publicId.slice(0, 8).toUpperCase() : order.publicId} · ${order.event.title}`,
      group: 'Ventas',
      keywords: [order.buyerEmail, order.buyerName, order.publicId],
      icon: <ModuleIcon name="orders" size={22} />,
      onSelect: go(`/orders/${order.id}`),
    }));

    return [
      ...navActions,
      ...actionItems,
      ...shortcutHelp,
      ...eventListStatus,
      ...eventActions,
      ...orderListStatus,
      ...orderActions,
    ];
  }, [
    cycle,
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
    revokeAll,
    role,
    router,
    setPreference,
    signOut,
    surfaceMode,
  ]);

  const placeholder = (() => {
    if (mode === 'shortcuts') return 'Atajos de teclado…';
    return 'Módulo, evento, compra o persona';
  })();

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      actions={actions}
      placeholder={placeholder}
      emptyMessage="Sin coincidencias. Prueba con otro término."
      groupOrder={[
        'Módulos',
        'Eventos',
        'Ventas',
        'Acciones',
        'Atajos',
        'Cuenta',
      ]}
    />
  );
}

export const ShellCommandPalette = memo(ShellCommandPaletteComponent);
