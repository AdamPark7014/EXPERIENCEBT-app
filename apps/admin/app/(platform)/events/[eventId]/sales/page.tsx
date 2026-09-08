'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Badge, Button, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useOrders, type OrderRow } from '@/lib/queries/orders';
import styles from '@/components/event-workspace/event-workspace.module.scss';

function matchesEvent(order: OrderRow, eventId: string, title: string, slug: string): boolean {
  const event = order.event;
  if (!event) return false;
  if (event.id && event.id === eventId) return true;
  if (slug && event.slug && event.slug === slug) return true;
  if (title && event.title === title) return true;
  return false;
}

export default function EventSalesPage() {
  const { eventId, event } = useEventWorkspace();
  const ordersQuery = useOrders({ scope: 'event-workspace', eventId });

  const rows = useMemo(() => {
    if (!event || !ordersQuery.data) return [];
    return ordersQuery.data.filter((order) =>
      matchesEvent(order, eventId, event.title, event.slug),
    );
  }, [event, eventId, ordersQuery.data]);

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
        description="GET /admin/orders filtradas por eventId (si viene en la fila), slug o título. El listado admin aún no acepta eventId como query."
        actions={
          <Link href="/orders">
            <Button type="button" variant="outline" size="sm">
              Órdenes globales
            </Button>
          </Link>
        }
      />

      {ordersQuery.isPending ? (
        <Skeleton shape="rect" height={180} />
      ) : ordersQuery.error ? (
        <EmptyState
          title="No se pudieron cargar las órdenes"
          description={
            ordersQuery.error instanceof Error
              ? ordersQuery.error.message
              : 'Error al consultar /admin/orders.'
          }
          illustration="error"
          tone="danger"
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Sin órdenes para este evento"
          description="Ninguna fila de /admin/orders coincide con el id, slug o título del evento."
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
        <div className={styles.tableWrap}>
          <table className={styles.table}>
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
              {rows.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link href={`/orders/${order.id}`}>{order.publicId}</Link>
                  </td>
                  <td>
                    <Badge tone="neutral" variant="soft" size="sm">
                      {order.status}
                    </Badge>
                  </td>
                  <td>{order.channel}</td>
                  <td>
                    {order.totalAmount} {order.currency}
                  </td>
                  <td>{order.buyerName || order.buyerEmail || '—'}</td>
                  <td>
                    {new Date(order.createdAt).toLocaleString('es-MX', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                      timeZone: 'America/Mexico_City',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
