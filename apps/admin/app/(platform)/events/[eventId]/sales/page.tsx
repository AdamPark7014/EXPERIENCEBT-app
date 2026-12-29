'use client';

import { useState } from 'react';
import { Button, EmptyState, FilterBar, type FilterDefinition, type FilterSelection } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { ModuleErrorState, ModuleTableSkeleton } from '@/components/event-workspace/modules';
import { count } from '@/lib/event-art';
import { useOrdersCount, useOrdersPages, useResendOrderEmail } from '@/lib/queries/orders';
import { useDebounced } from '@/lib/use-debounced';
import { useSession } from '@/lib/use-session';
import { OrdersTable } from '../../../orders/_components/OrdersTable';
import { CHANNEL_LABELS, STATUS_META } from '../../../orders/_lib/format';
import { EventRefunds } from './EventRefunds';
import styles from '../../../orders/orders.module.scss';

const FILTERS: FilterDefinition[] = [
  {
    id: 'status',
    label: 'Estado',
    multiple: true,
    options: Object.entries(STATUS_META).map(([value, meta]) => ({ value, label: meta.label })),
  },
  {
    id: 'channel',
    label: 'Canal',
    multiple: true,
    options: (['WEB', 'TAQUILLA', 'API', 'ADMIN'] as const).map((value) => ({ value, label: CHANNEL_LABELS[value] })),
  },
];

/** Compras del evento. Busca y filtra el servidor: antes solo buscaba entre las 200 más recientes. */
export default function EventSalesPage() {
  const { eventId, event } = useEventWorkspace();
  const { role, can } = useSession();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FilterSelection>({});
  const q = useDebounced(search);
  const query = { eventId, q, statuses: filters.status, channels: filters.channel };
  const pages = useOrdersPages(query);
  const total = useOrdersCount(query).data?.total;
  const resend = useResendOrderEmail();

  const orders = pages.data?.pages.flat() ?? [];
  const filtered = Boolean(q) || Boolean(filters.status?.length) || Boolean(filters.channel?.length);

  if (pages.error && !pages.data) {
    return (
      <ModuleErrorState
        title="No se pudieron cargar las compras"
        error={pages.error}
        onRetry={() => void pages.refetch()}
      />
    );
  }

  return (
    <div className={styles.list}>
      {event?.status === 'CANCELLED' && role !== 'PROMOTER' && can('payment:refund') ? (
        <EventRefunds eventId={eventId} />
      ) : null}
      <div className={styles.listBar}>
        <FilterBar
          filters={FILTERS}
          value={filters}
          onChange={setFilters}
          search={{ value: search, onChange: setSearch, placeholder: 'Nombre, correo o folio' }}
        />
        {total == null ? null : (
          <p className={styles.listCount}>
            {count(total)} {total === 1 ? 'compra' : 'compras'}
          </p>
        )}
      </div>

      {pages.isPending ? (
        <ModuleTableSkeleton rows={8} />
      ) : orders.length === 0 ? (
        <EmptyState
          title={filtered ? 'Sin coincidencias' : 'Todavía no hay compras'}
          description={
            filtered
              ? 'Prueba con otra palabra o quita los filtros.'
              : 'Cuando alguien compre en línea o en taquilla aparece aquí al momento.'
          }
          illustration={filtered ? 'search' : 'inbox'}
          action={
            filtered ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setFilters({});
                }}
              >
                Limpiar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <OrdersTable
          label="Compras del evento"
          orders={orders}
          hrefFor={(order) => eventWorkspaceHref(eventId, `sales/orders/${order.id}`)}
          free={orders.every((o) => Number(o.totalAmount) === 0)}
          onResend={
            role === 'PROMOTER'
              ? undefined
              : (order) =>
                  resend.mutate(order.id, {
                    onSuccess: () => toast.success(`Boletos reenviados a ${order.buyerEmail}`),
                    onError: (error) =>
                      toast.error(error instanceof Error ? error.message : 'No se pudieron reenviar los boletos'),
                  })
          }
        />
      )}

      {pages.hasNextPage ? (
        <div className={styles.loadMore}>
          <Button
            variant="secondary"
            size="md"
            disabled={pages.isFetchingNextPage}
            onClick={() => void pages.fetchNextPage()}
          >
            {pages.isFetchingNextPage ? 'Cargando' : 'Ver más compras'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
