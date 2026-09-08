'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Badge, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { useOrders, type OrderRow } from '@/lib/queries/orders';
import styles from '@/components/event-workspace/event-workspace.module.scss';

function matchesEvent(order: OrderRow, title: string, slug: string): boolean {
  const event = order.event;
  if (!event) return false;
  if (slug && event.slug && event.slug === slug) return true;
  if (title && event.title === title) return true;
  return false;
}

export default function EventVentasPage() {
  const { event } = useEventWorkspace();
  const ordersQuery = useOrders({ scope: 'event-workspace' });

  const rows = useMemo(() => {
    if (!event || !ordersQuery.data) return [];
    return ordersQuery.data.filter((order) =>
      matchesEvent(order, event.title, event.slug),
    );
  }, [event, ordersQuery.data]);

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
        description="Fuente: GET /admin/orders, filtradas por slug/título del evento en cliente (el listado admin no envía eventId)."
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
          description="No hay filas en /admin/orders que coincidan con el slug o título del evento."
          illustration="inbox"
          action={
            <Link href="/orders" className={styles.muted}>
              Ver todas las órdenes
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
