'use client';

import { buyerName, gatewayLabel, paymentStatusLabel } from '@/lib/payment-labels';
import Link from 'next/link';
import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { Badge, Button, EmptyState, PageHeader } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import {
  ModuleErrorState,
  ModuleTableSkeleton,
} from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { useOrder } from '@/lib/queries/orders';
import {
  ChannelBadge,
  OrderStatusBadge,
} from '../../../../../orders/_components/OrderBadges';
import {
  flattenTickets,
  formatDateTime,
  money,
} from '../../../../../orders/_lib/format';
import { parseOrderDetail } from '../../../../../orders/_lib/parse';
import styles from '@/components/event-workspace/event-workspace.module.scss';

const TICKET_STATUS_ES: Record<string, string> = {
  VALID: 'Válido',
  SOLD: 'Vendido',
  USED: 'Usado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
  RESERVED: 'Apartado',
  TRANSFERRED: 'Transferido',
};

export default function EventSalesOrderDetailPage() {
  const params = useParams();
  const orderId = String(params.orderId ?? '');
  const { eventId } = useEventWorkspace();
  const salesHref = eventWorkspaceHref(eventId, 'sales');
  const orderQuery = useOrder(orderId);

  const order = useMemo(
    () => parseOrderDetail(orderQuery.data),
    [orderQuery.data],
  );
  const tickets = useMemo(
    () => (order ? flattenTickets(order) : []),
    [order],
  );

  if (orderQuery.isPending) {
    return <ModuleTableSkeleton rows={8} />;
  }

  if (orderQuery.error || !order) {
    return (
      <ModuleErrorState
        title="No se pudo cargar la orden"
        error={orderQuery.error ?? new Error('La orden no existe o no tienes acceso.')}
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }

  return (
    <div className={styles.sectionStack}>
      <PageHeader bordered={false} headingLevel={2}
        title={`Orden ${order.publicId.length > 14 ? order.publicId.slice(0, 8).toUpperCase() : order.publicId}`}
        description={`${order.event.title} · ${formatDateTime(order.createdAt)}`}
        actions={
          <div className={styles.actionsRow}>
            <Link href={salesHref}>
              <Button type="button" variant="outline" size="sm">
                Volver a Ventas
              </Button>
            </Link>
            <Link href={`/orders/${order.id}`}>
              <Button type="button" variant="secondary" size="sm">
                Ver detalle completo
              </Button>
            </Link>
          </div>
        }
      >
        <div className={styles.actionsRow}>
          <OrderStatusBadge status={order.status} />
          <ChannelBadge channel={order.channel} />
          {order.emailDeliveryBlocked ? (
            <Badge tone="warning" variant="soft" size="sm" dot>
              Correo inhabilitado
            </Badge>
          ) : null}
        </div>
      </PageHeader>

      <dl className={styles.detailList}>
        <div className={styles.detailRow}>
          <dt>Total</dt>
          <dd>{money(order.totalAmount, order.currency)}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Comprador</dt>
          <dd>{buyerName(order.buyerName)}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Email</dt>
          <dd>{order.buyerEmail || '—'}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Pago</dt>
          <dd>
            {order.payment
              ? `${gatewayLabel(order.payment.gateway)} · ${paymentStatusLabel(order.payment.status)}`
              : '—'}
          </dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Creada</dt>
          <dd>{formatDateTime(order.createdAt)}</dd>
        </div>
      </dl>

      {order.registration.length > 0 ? (
        <section aria-labelledby="order-registration">
          <h2 id="order-registration" className={moduleStyles.settingsSectionTitle}>
            Registro
          </h2>
          <dl className={styles.detailList}>
            {order.registration.map((field) => (
              <div key={field.label} className={styles.detailRow}>
                <dt>{field.label}</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {tickets.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={moduleStyles.tableDense}>
            <thead>
              <tr>
                <th>Código</th>
                <th>Estado</th>
                <th>Asiento</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td className={moduleStyles.mono}>{ticket.code}</td>
                  <td>{TICKET_STATUS_ES[ticket.status] ?? ticket.status}</td>
                  <td>
                    {[ticket.section, ticket.row, ticket.seatNumber]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          size="sm"
          title="Sin boletos en la respuesta"
          description="Esta compra no tiene boletos asignados."
          illustration="inbox"
        />
      )}
    </div>
  );
}
