'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  FilterBar,
  PageHeader,
  type FilterDefinition,
  type FilterSelection,
} from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import {
  ModuleErrorState,
  ModuleTableSkeleton,
} from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { useOrders, type OrderRow } from '@/lib/queries/orders';
import {
  CHANNEL_LABELS,
  channelLabel,
  money,
  orderMatchesQuery,
  statusMeta,
} from '../../../orders/_lib/format';
import styles from '@/components/event-workspace/event-workspace.module.scss';

const PAGE_SIZE = 25;
/** API max page; no eventId filter server-side yet. */
const FETCH_LIMIT = 200;

function matchesEvent(
  order: OrderRow,
  eventId: string,
  title: string,
  slug: string,
): boolean {
  const event = order.event;
  if (!event) return false;
  if (event.id && event.id === eventId) return true;
  if (slug && event.slug && event.slug === slug) return true;
  if (title && event.title === title) return true;
  return false;
}

export default function EventSalesPage() {
  const router = useRouter();
  const { eventId, event } = useEventWorkspace();
  const ordersQuery = useOrders({
    scope: 'event-workspace',
    eventId,
    limit: FETCH_LIMIT,
  });

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<FilterSelection>({});
  const [page, setPage] = useState(0);

  const eventRows = useMemo(() => {
    if (!event || !ordersQuery.data) return [];
    return ordersQuery.data.filter((order) =>
      matchesEvent(order, eventId, event.title, event.slug),
    );
  }, [event, eventId, ordersQuery.data]);

  const statusFilter = filters.status;
  const channelFilter = filters.channel;

  const filtered = useMemo(() => {
    return eventRows.filter((order) => {
      if (statusFilter?.length && !statusFilter.includes(order.status)) return false;
      if (channelFilter?.length && !channelFilter.includes(order.channel)) return false;
      return orderMatchesQuery(order, deferredSearch);
    });
  }, [channelFilter, deferredSearch, eventRows, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  const filterDefs: FilterDefinition[] = useMemo(() => {
    const statusCounts = new Map<string, number>();
    const channelCounts = new Map<string, number>();
    for (const order of eventRows) {
      statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1);
      channelCounts.set(order.channel, (channelCounts.get(order.channel) ?? 0) + 1);
    }
    return [
      {
        id: 'status',
        label: 'Estado',
        multiple: true,
        options: [...statusCounts.entries()].map(([value, count]) => ({
          value,
          label: statusMeta(value).label,
          count,
        })),
      },
      {
        id: 'channel',
        label: 'Canal',
        multiple: true,
        options: [...channelCounts.entries()].map(([value, count]) => ({
          value,
          label: CHANNEL_LABELS[value as keyof typeof CHANNEL_LABELS] ?? value,
          count,
        })),
      },
    ];
  }, [eventRows]);

  if (!event) {
    return (
      <EmptyState
        title="Sin contexto de evento"
        description="No hay evento cargado para filtrar ventas."
        illustration="error"
        tone="danger"
      />
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Ventas"
        title="Órdenes del evento"
        description="GET /admin/orders (límite 200). El listado aún no acepta eventId; se filtra por slug o título del evento en cliente."
        actions={
          <div className={styles.actionsRow}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={ordersQuery.isFetching}
              onClick={() => void ordersQuery.refetch()}
            >
              Actualizar
            </Button>
            <Link href="/orders">
              <Button type="button" variant="outline" size="sm">
                Órdenes globales
              </Button>
            </Link>
          </div>
        }
      />

      {ordersQuery.isPending ? (
        <ModuleTableSkeleton rows={8} />
      ) : ordersQuery.error ? (
        <ModuleErrorState
          title="No se pudieron cargar las órdenes"
          error={ordersQuery.error}
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : eventRows.length === 0 ? (
        <EmptyState
          title="Sin órdenes para este evento"
          description="Ninguna fila de /admin/orders coincide con el slug o título del evento (el API no expone event.id en el listado)."
          illustration="inbox"
          action={
            <Link href={eventWorkspaceHref(eventId, 'box-office')}>
              <Button type="button" variant="secondary" size="sm">
                Ver taquillas
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <FilterBar
            filters={filterDefs}
            value={filters}
            onChange={(next) => {
              setFilters(next);
              setPage(0);
            }}
            search={{
              value: search,
              onChange: (value) => {
                setSearch(value);
                setPage(0);
              },
              placeholder: 'Buscar referencia, comprador…',
            }}
          />

          <div className={moduleStyles.toolbar}>
            <p className={moduleStyles.toolbarMeta}>
              {filtered.length} de {eventRows.length} órdenes del evento
              {ordersQuery.data && ordersQuery.data.length >= FETCH_LIMIT
                ? ` · ventana API ${FETCH_LIMIT} (puede haber más en globales)`
                : null}
            </p>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              size="sm"
              title="Sin coincidencias"
              description="Prueba otro término o limpia los filtros."
              illustration="inbox"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setFilters({});
                    setPage(0);
                  }}
                >
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <>
              <div className={styles.tableWrap}>
                <table className={moduleStyles.tableDense}>
                  <thead>
                    <tr>
                      <th>ID público</th>
                      <th>Estado</th>
                      <th>Canal</th>
                      <th>Total</th>
                      <th>Comprador</th>
                      <th>Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((order) => {
                      const href = eventWorkspaceHref(
                        eventId,
                        `sales/orders/${order.id}`,
                      );
                      const meta = statusMeta(order.status);
                      return (
                        <tr
                          key={order.id}
                          data-clickable="true"
                          onClick={(clickEvent) => {
                            if (
                              clickEvent.metaKey ||
                              clickEvent.ctrlKey ||
                              clickEvent.shiftKey ||
                              clickEvent.altKey
                            ) {
                              return;
                            }
                            router.push(href);
                          }}
                        >
                          <td>
                            <Link
                              href={href}
                              className={moduleStyles.linkCell}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className={moduleStyles.mono}>{order.publicId}</span>
                            </Link>
                          </td>
                          <td>
                            <Badge tone={meta.tone} variant="soft" size="sm">
                              {meta.label}
                            </Badge>
                          </td>
                          <td>{channelLabel(order.channel)}</td>
                          <td>{money(order.totalAmount, order.currency)}</td>
                          <td>{order.buyerName || order.buyerEmail || '—'}</td>
                          <td>
                            {new Date(order.createdAt).toLocaleString('es-MX', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                              timeZone: 'America/Mexico_City',
                            })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pageCount > 1 ? (
                <div className={moduleStyles.pagination}>
                  <p className={moduleStyles.paginationMeta}>
                    Página {safePage + 1} de {pageCount}
                  </p>
                  <div className={moduleStyles.paginationActions}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= pageCount - 1}
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
