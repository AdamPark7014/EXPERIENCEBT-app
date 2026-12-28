'use client';

import Link from 'next/link';
import { Badge, EmptyState } from '@boletera/ui';
import { formatShortDate } from '../_lib/format';
import type { OrderException } from '../_lib/types';
import styles from '../orders.module.scss';

const KIND_TONE = {
  failed: 'danger',
  stale_pending: 'warning',
  pending_refund: 'warning',
  partial_refund: 'info',
} as const;

type OrdersExceptionsProps = {
  exceptions: readonly OrderException[];
};

export function OrdersExceptions({ exceptions }: OrdersExceptionsProps) {
  return (
    <section className={styles.exceptions} aria-labelledby="orders-exceptions-title">
      <div className={styles.exceptionsHead}>
        <h2 id="orders-exceptions-title">Por resolver</h2>
        <Badge tone={exceptions.length ? 'warning' : 'success'} variant="soft" size="sm" dot>
          {exceptions.length
            ? `${exceptions.length} por revisar`
            : 'Sin excepciones'}
        </Badge>
      </div>

      {exceptions.length === 0 ? (
        <EmptyState
          title="Todo en orden"
          description="No hay cobros fallidos, pendientes vencidos ni reembolsos parciales."
          illustration="success"
          size="sm"
          tone="success"
        />
      ) : (
        <ul className={styles.exceptionList}>
          {exceptions.slice(0, 8).map((item) => (
            <li key={`${item.kind}-${item.orderId}`}>
              <Link href={`/orders/${item.orderId}`} className={styles.exceptionRow}>
                <span className={styles.exceptionWho}>
                  <strong>{item.buyer}</strong>
                  <small>{item.eventTitle}</small>
                </span>
                <Badge tone={KIND_TONE[item.kind]} variant="soft" size="sm" dot>
                  {item.label}
                </Badge>
                <span className={styles.exceptionTotal}>
                  <strong>{item.total.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</strong>
                  <time dateTime={item.createdAt}>{formatShortDate(item.createdAt)}</time>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
