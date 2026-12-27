'use client';

import Link from 'next/link';
import { gatewayLabel, paymentStatusLabel } from '@/lib/payment-labels';
import type { OrderRow } from '@/lib/queries/orders';
import { readableLabel } from '@/lib/readable-label';
import { canResendEmail, channelLabel, formatShortDate, money, statusMeta } from '../_lib/format';
import styles from './orders-table.module.scss';

/** La taquilla guarda un correo interno cuando el comprador no da el suyo: no le dice nada a nadie. */
const POS_MAIL = '@pos.boletera.local';

type Props = {
  orders: readonly OrderRow[];
  hrefFor: (order: OrderRow) => string;
  label: string;
  /** Todas las compras: de qué evento es cada una. Dentro de un evento sobra. */
  showEvent?: boolean;
  /** Eventos sin cobro: no hay pago ni total que enseñar. */
  free?: boolean;
  selectedKeys?: readonly string[];
  onSelectionChange?: (keys: string[]) => void;
  /** Reenviar los boletos sin abrir la compra. */
  onResend?: (order: OrderRow) => void;
};

/** Folio corto: los de la tienda son de 36 caracteres. */
export function shortFolio(publicId: string): string {
  return publicId.length > 14 ? publicId.slice(0, 8).toUpperCase() : publicId;
}

/**
 * Lista de compras (26-12-2026), la misma en Ventas y dentro del evento. Primero quién compró, que es lo que se busca;
 * lo normal va en gris y solo resalta lo que no salió bien.
 */
export function OrdersTable({
  orders,
  hrefFor,
  label,
  showEvent = false,
  free = false,
  selectedKeys,
  onSelectionChange,
  onResend,
}: Props) {
  const selectable = Boolean(selectedKeys && onSelectionChange);
  const selected = new Set(selectedKeys);
  const allSelected = orders.length > 0 && orders.every((o) => selected.has(o.id));
  const toggle = (id: string) => {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    onSelectionChange?.([...selected]);
  };

  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>{label}</caption>
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" className={styles.check}>
                <input
                  type="checkbox"
                  aria-label="Seleccionar todas las compras a la vista"
                  checked={allSelected}
                  onChange={() => onSelectionChange?.(allSelected ? [] : orders.map((o) => o.id))}
                />
              </th>
            ) : null}
            <th scope="col">Comprador</th>
            {showEvent ? <th scope="col">Evento</th> : null}
            <th scope="col">Compra</th>
            <th scope="col">Canal</th>
            <th scope="col">Estado</th>
            {free ? null : (
              <th scope="col" className={styles.num}>
                Total
              </th>
            )}
            {onResend ? (
              <th scope="col">
                <span className={styles.srOnly}>Acciones</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const meta = statusMeta(order.status);
            const name = order.buyerName ? readableLabel(order.buyerName, false) : order.buyerEmail || 'Sin nombre';
            return (
              <tr key={order.id} data-selected={selected.has(order.id) || undefined}>
                {selectable ? (
                  <td className={styles.check}>
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar la compra de ${name}`}
                      checked={selected.has(order.id)}
                      onChange={() => toggle(order.id)}
                    />
                  </td>
                ) : null}
                <th scope="row" className={styles.buyer}>
                  <Link href={hrefFor(order)} className={styles.link}>
                    {name}
                  </Link>
                  {order.buyerName && order.buyerEmail && !order.buyerEmail.endsWith(POS_MAIL) ? <small>{order.buyerEmail}</small> : null}
                </th>
                {showEvent ? <td className={styles.event}>{order.event.title}</td> : null}
                <td className={styles.when}>
                  <time dateTime={order.createdAt}>{formatShortDate(order.createdAt)}</time>
                  <small title={order.publicId}>{shortFolio(order.publicId)}</small>
                </td>
                <td className={styles.channel}>
                  {channelLabel(order.channel)}
                  {order.payment && !free ? (
                    <small title={paymentStatusLabel(order.payment.status)}>{gatewayLabel(order.payment.gateway)}</small>
                  ) : null}
                </td>
                <td className={styles.state}>
                  <span className={styles.status} data-tone={meta.tone}>
                    {meta.label}
                  </span>
                  {order.emailDeliveryBlocked ? <small>Ya entró al evento</small> : null}
                </td>
                {free ? null : <td className={styles.num}>{money(order.totalAmount, order.currency)}</td>}
                {onResend ? (
                  <td className={styles.actions}>
                    {canResendEmail(order) ? (
                      <button type="button" onClick={() => onResend(order)} aria-label={`Reenviar boletos a ${name}`}>
                        Reenviar
                      </button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
