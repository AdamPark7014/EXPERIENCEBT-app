'use client';

import { buyerName, paidWithLabel, paymentLabel, paymentStatusLabel } from '@/lib/payment-labels';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, EmptyState } from '@boletera/ui';
import { PageHeader } from '@boletera/ui/src/components/PageHeader';
import { Section } from '@boletera/ui/src/components/Section';
import { StatusDot } from '@boletera/ui/src/components/StatusDot';
import { Timeline } from '@boletera/ui/src/components/Timeline';
import { useToast } from '@/components/Toast/ToastProvider';
import { http, isUncertainError } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { useAuditLog } from '@/lib/queries/audit';
import { useFraudFlags } from '@/lib/queries/fraud';
import {
  useCancelOrder,
  useForceResendOrderEmail,
  useOrder,
  useResendOrderEmail,
  useUpdateBuyerEmail,
} from '@/lib/queries/orders';
import { useSession } from '@/lib/use-session';
import { ChannelBadge, OrderStatusBadge } from '../_components/OrderBadges';
import { OrdersPageSkeleton } from '../_components/OrdersPageSkeleton';
import { ConfirmActionModal } from '../_lib/ConfirmActionModal';
import {
  canCancel,
  canForceResendEmail,
  canRequestRefund,
  hasBuyerEmail,
  canResendEmail,
  flattenTickets,
  formatDateTime,
  money,
} from '../_lib/format';
import { parseFraudFlagList, parseOrderDetail } from '../_lib/parse';
import {
  buildOrderTimeline,
  describeSeat,
  fraudReason,
  fraudSeverityLabel,
  fraudStatusLabel,
  fraudTone,
  orderAuditEntries,
  orderFraudFlags,
} from '../_lib/timeline';
import type { RefundReasonCode } from '../_lib/types';
import styles from '../orders.module.scss';

type ConfirmIntent = 'cancel' | 'refund' | 'resend' | 'force-resend' | 'complete-refund' | 'withdraw-refund' | 'email' | null;

type RefundResult = {
  refund: { status: string };
  message?: string;
};

/** Estados del boleto en español (la API los manda en inglés). */
const REFUND_REASONS: { value: RefundReasonCode; label: string; hint: string }[] = [
  { value: 'CUSTOMER_REQUEST', label: 'El cliente lo pidió', hint: 'Se devuelve todo menos el cargo por servicio.' },
  { value: 'TICKET_NOT_RECEIVED', label: 'Se cobró y no recibió boletos', hint: 'Se devuelve todo, también el cargo.' },
];

const REFUND_REASON_ES: Record<string, string> = {
  CUSTOMER_REQUEST: 'Lo pidió el cliente',
  EVENT_CANCELLED: 'Evento cancelado',
  TICKET_NOT_RECEIVED: 'Cobro sin boletos',
};

const REFUND_STATUS_ES: Record<string, string> = {
  PENDING: 'Pendiente',
  PROCESSING: 'En proceso',
  COMPLETED: 'Hecho',
  FAILED: 'No se hizo',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
};

const TICKET_STATUS_ES: Record<string, string> = {
  VALID: 'Válido',
  SOLD: 'Vendido',
  USED: 'Usado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
  RESERVED: 'Apartado',
  TRANSFERRED: 'Transferido',
};

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = String(params.id ?? '');
  const toast = useToast();
  const session = useSession();
  const client = useQueryClient();

  const orderQuery = useOrder(orderId);
  const order = useMemo(
    () => parseOrderDetail(orderQuery.data),
    [orderQuery.data],
  );

  // En la consola de ExperienceBT la sesión no trae cliente: la auditoría se pide con el cliente de la orden.
  const raw = orderQuery.data as { organizationId?: unknown; event?: { organizationId?: unknown } } | undefined;
  const orderOrgId =
    typeof raw?.organizationId === 'string'
      ? raw.organizationId
      : typeof raw?.event?.organizationId === 'string'
        ? raw.event.organizationId
        : null;
  const auditOrgId = orderOrgId ?? session.organizationId;
  const auditQuery = useAuditLog(order ? auditOrgId : null, 120, order?.id);
  const fraudQuery = useFraudFlags(100, session.can('audit:read'));

  const cancelMutation = useCancelOrder();
  const resendMutation = useResendOrderEmail();
  const forceResendMutation = useForceResendOrderEmail();
  const emailMutation = useUpdateBuyerEmail();
  // El promotor es de solo lectura (Adam, 13-12-2026): el servidor le niega reenviar, corregir, reembolsar o
  // cancelar. No se le muestran botones que fallarían; el cambio se pide a ExperienceBT en la Conversación.
  const readOnly = session.role === 'PROMOTER';
  const [newEmail, setNewEmail] = useState('');
  const [resendToNew, setResendToNew] = useState(true);

  const refundMutation = useMutation({
    mutationFn: (input: { id: string; reasonCode: RefundReasonCode; notes?: string }) =>
      http<RefundResult>(`/admin/orders/${input.id}/refund`, {
        method: 'POST',
        body: { reasonCode: input.reasonCode, notes: input.notes },
      }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      void client.invalidateQueries({ queryKey: queryKeys.orders.all });
    },
  });

  const completeRefundMutation = useMutation({
    mutationFn: ({
      refundId,
      banorteReference,
    }: {
      refundId: string;
      banorteReference?: string;
    }) =>
      http(`/payments/refunds/${refundId}/complete`, {
        method: 'POST',
        body: { banorteReference },
      }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      void client.invalidateQueries({ queryKey: queryKeys.orders.all });
    },
  });

  const withdrawRefundMutation = useMutation({
    mutationFn: (refundId: string) => http(`/payments/refunds/${refundId}/cancel`, { method: 'POST' }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      void client.invalidateQueries({ queryKey: queryKeys.orders.all });
    },
  });

  const [intent, setIntent] = useState<ConfirmIntent>(null);
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null);
  const [banorteRef, setBanorteRef] = useState('');
  const [refundReason, setRefundReason] = useState<RefundReasonCode>('CUSTOMER_REQUEST');
  const [refundNote, setRefundNote] = useState('');

  const timeline = useMemo(
    () =>
      order
        ? buildOrderTimeline(order, orderAuditEntries(auditQuery.data ?? [], order.id, order.publicId))
        : [],
    [auditQuery.data, order],
  );

  const tickets = order ? flattenTickets(order) : [];
  const cash = order?.payment?.gateway?.toUpperCase() === 'CASH' || Number(order?.totalAmount) === 0;
  const pendingRefunds = order?.refunds.filter((r) => r.status === 'PENDING') ?? [];

  // Lo que se devuelve con el motivo elegido; si el evento se canceló o no hubo boleto, el motivo ya está decidido.
  const options = order?.refundOptions ?? null;
  const refund = options
    ? {
        reason: options.forcedReason ?? refundReason,
        amount: !options.forcedReason && refundReason === 'TICKET_NOT_RECEIVED' ? options.amountWithFee : options.amount,
        withFee: Boolean(options.forcedReason) || refundReason === 'TICKET_NOT_RECEIVED',
        fee: options.forcedReason ? Number(order?.fees ?? 0) : options.keptFee,
      }
    : null;

  const flags = useMemo(() => {
    if (!order) return [];
    const fromOrder = order.fraudFlags ?? [];
    if (fromOrder.length > 0) return fromOrder;
    return orderFraudFlags(parseFraudFlagList(fraudQuery.data), order.id);
  }, [fraudQuery.data, order]);

  const busy =
    cancelMutation.isPending ||
    resendMutation.isPending ||
    forceResendMutation.isPending ||
    emailMutation.isPending ||
    refundMutation.isPending ||
    completeRefundMutation.isPending ||
    withdrawRefundMutation.isPending;

  async function runConfirmedAction() {
    if (!order || !intent) return;
    try {
      if (intent === 'cancel') {
        await cancelMutation.mutateAsync(order.id);
        toast.success('Compra cancelada');
      } else if (intent === 'resend') {
        await resendMutation.mutateAsync(order.id);
        toast.success(`Correo reenviado a ${order.buyerEmail}`);
      } else if (intent === 'email') {
        const email = newEmail.trim().toLowerCase();
        const resend = resendToNew && canResendEmail(order);
        await emailMutation.mutateAsync({ orderId: order.id, email, resend });
        toast.success(resend ? `Correo corregido; los boletos se enviaron a ${email}` : `Correo corregido a ${email}`);
      } else if (intent === 'force-resend') {
        await forceResendMutation.mutateAsync(order.id);
        toast.success(`Reenvío forzado en camino a ${order.buyerEmail}`);
      } else if (intent === 'refund') {
        const res = await refundMutation.mutateAsync({
          id: order.id,
          reasonCode: refund?.reason ?? 'CUSTOMER_REQUEST',
          notes: refundNote.trim() || undefined,
        });
        if (res.refund?.status === 'PENDING') {
          toast.success(
            'Reembolso pedido. Devuelve el dinero desde el banco y luego márcalo como hecho aquí.',
          );
        } else {
          toast.success(res.message || `Reembolso: ${(REFUND_STATUS_ES[res.refund?.status] ?? 'registrado').toLowerCase()}`);
        }
      } else if (intent === 'complete-refund' && refundTargetId) {
        await completeRefundMutation.mutateAsync({
          refundId: refundTargetId,
          banorteReference: banorteRef.trim() || undefined,
        });
        toast.success('Reembolso hecho. Los boletos vuelven a la venta.');
      } else if (intent === 'withdraw-refund' && refundTargetId) {
        await withdrawRefundMutation.mutateAsync(refundTargetId);
        toast.success('Solicitud retirada. Los boletos vuelven a servir en la puerta.');
      }
      setIntent(null);
      setRefundTargetId(null);
      setBanorteRef('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo completar la acción');
      // Pudo quedar hecho: se cierra la ventana y la compra se vuelve a leer para ver cómo quedó.
      if (isUncertainError(error)) {
        setIntent(null);
        void orderQuery.refetch();
      }
    }
  }

  if (orderQuery.isPending) {
    return <OrdersPageSkeleton variant="detail" />;
  }

  if (orderQuery.error || !order) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="No se pudo cargar la compra"
          description={
            orderQuery.error instanceof Error
              ? orderQuery.error.message
              : 'Esta compra no existe o no tienes acceso.'
          }
          illustration="error"
          tone="danger"
          action={
            <Link href="/orders" className={styles.backLink}>
              Volver a Ventas
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title={`Compra ${order.publicId.length > 14 ? order.publicId.slice(0, 8).toUpperCase() : order.publicId}`}
        description={`${order.event.title} · ${formatDateTime(order.createdAt)}`}
        actions={
          <div className={styles.detailActions}>
            {!readOnly && hasBuyerEmail(order) && canResendEmail(order) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setIntent('resend')}
              >
                Reenviar correo
              </Button>
            )}
            {!readOnly && hasBuyerEmail(order) && canForceResendEmail(order, session.role) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setIntent('force-resend')}
              >
                Forzar reenvío
              </Button>
            )}
            {!readOnly && canRequestRefund(order) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setRefundReason('CUSTOMER_REQUEST');
                  setRefundNote('');
                  setIntent('refund');
                }}
              >
                Reembolsar
              </Button>
            )}
            {!readOnly && canCancel(order) && (
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => setIntent('cancel')}
              >
                Cancelar
              </Button>
            )}
          </div>
        }
      >
        <div className={styles.detailStatusRow}>
          <OrderStatusBadge status={order.status} />
          <ChannelBadge channel={order.channel} />
          {order.emailDeliveryBlocked && (
            <Badge tone="warning" variant="soft" size="sm" dot>
              Ya entró: correo cerrado
            </Badge>
          )}
          {pendingRefunds.length > 0 && (
            <Badge tone="warning" variant="soft" size="sm" dot>
              {pendingRefunds.length === 1 ? 'Reembolso pendiente' : `${pendingRefunds.length} reembolsos pendientes`}
            </Badge>
          )}
        </div>
      </PageHeader>

      {order.emailDeliveryBlocked && (
        <p className={styles.alertBanner} role="status">
          Esta persona ya entró
          {order.emailDeliveryBlockedAt ? ` (${formatDateTime(order.emailDeliveryBlockedAt)})` : ''}: sus boletos ya no se
          reenvían ni se descargan desde el correo, para que nadie más los use. En la puerta siguen sirviendo para salir y
          volver a entrar.
        </p>
      )}

      {options?.forcedReason === 'TICKET_NOT_RECEIVED' && !options.pending && (
        <p className={styles.alertBanner} role="status">
          Se cobraron {money(options.amount, order.currency)} y ya no había boletos que entregar.
          {readOnly ? ' ExperienceBT debe devolver el dinero completo.' : ' Hay que devolver el dinero completo.'}
        </p>
      )}

      {pendingRefunds.length > 0 && (
        <p className={styles.alertBanner} role="status">
          {readOnly
            ? 'El reembolso ya está pedido. Los boletos vuelven a la venta cuando se devuelva el dinero.'
            : 'Falta devolver el dinero desde el banco. Al terminar, márcalo como hecho aquí abajo y los boletos vuelven a la venta.'}
        </p>
      )}

      <div className={styles.detailLayout}>
        <div className={styles.detailMain}>
          <Section title="Boletos" description={tickets.length === 1 ? '1 boleto' : `${tickets.length} boletos`}>
            {tickets.length === 0 ? (
              <EmptyState
                title="Sin boletos"
                description={order.status === 'REFUNDED' ? 'Se anularon con el reembolso.' : 'Se crean cuando la compra queda pagada.'}
                illustration="seats"
                size="sm"
              />
            ) : (
              <div className={styles.ticketTableWrap} role="region" aria-label="Boletos">
                <table className={styles.ticketTable}>
                  <thead>
                    <tr>
                      <th scope="col">Código</th>
                      <th scope="col">Asiento</th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => (
                      <tr key={ticket.id || ticket.code}>
                        <td>
                          <code className={styles.code}>{ticket.code}</code>
                        </td>
                        <td>
                          {describeSeat(ticket)}
                          {ticket.emailDeliveryBlocked ? <small className={styles.muted}> Ya entró, no se reenvía</small> : null}
                        </td>
                        <td>
                          <StatusDot
                            tone={
                              ticket.status === 'VALID' || ticket.status === 'SOLD'
                                ? 'success'
                                : ticket.status === 'USED'
                                  ? 'info'
                                  : ticket.status === 'CANCELLED' ||
                                      ticket.status === 'REFUNDED'
                                    ? 'danger'
                                    : 'neutral'
                            }
                            label={TICKET_STATUS_ES[ticket.status] ?? ticket.status}
                            size="sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          {order.refunds.length > 0 ? (
          <Section title="Reembolsos">
              <ul className={styles.refundList}>
                {order.refunds.map((refund) => (
                  <li key={refund.id} className={styles.refundRow}>
                    <div>
                      <p>
                        {money(refund.amount, order.currency)}{' '}
                        <Badge
                          tone={
                            refund.status === 'COMPLETED'
                              ? 'success'
                              : refund.status === 'PENDING'
                                ? 'warning'
                                : 'danger'
                          }
                          size="sm"
                          dot
                        >
                          {REFUND_STATUS_ES[refund.status] ?? refund.status}
                        </Badge>
                      </p>
                      <small>
                        {formatDateTime(refund.requestedAt)}
                        {refund.reason && REFUND_REASON_ES[refund.reason] ? ` · ${REFUND_REASON_ES[refund.reason]}` : ''}
                        {refund.notes ? ` · ${refund.notes}` : ''}
                      </small>
                    </div>
                    {!readOnly && refund.status === 'PENDING' && (
                      <div className={styles.refundActions}>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setRefundTargetId(refund.id);
                            setIntent('withdraw-refund');
                          }}
                        >
                          Retirar solicitud
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setRefundTargetId(refund.id);
                            setBanorteRef('');
                            setIntent('complete-refund');
                          }}
                        >
                          Marcar como hecho
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
          </Section>
          ) : null}

          <Section title="Historial">
            <Timeline items={timeline} label="Historial de la compra" density="md" />
          </Section>
        </div>

        <aside className={styles.detailSide} aria-label="Datos de la compra">
          <Section title="Comprador" headingLevel="h2">
            <dl className={styles.metaList}>
              <div>
                <dt>Nombre</dt>
                <dd>{buyerName(order.buyerName)}</dd>
              </div>
              <div>
                <dt>Correo</dt>
                <dd className={styles.emailRow}>
                  {hasBuyerEmail(order) ? (
                    <a href={`mailto:${order.buyerEmail}`}>{order.buyerEmail}</a>
                  ) : (
                    <span>Sin correo</span>
                  )}
                  {readOnly ? null : (
                  <button
                    type="button"
                    className={styles.inlineAction}
                    disabled={busy}
                    onClick={() => {
                      setNewEmail(hasBuyerEmail(order) ? order.buyerEmail : '');
                      setResendToNew(canResendEmail(order));
                      setIntent('email');
                    }}
                  >
                    {hasBuyerEmail(order) ? 'Corregir' : 'Agregar'}
                  </button>
                  )}
                </dd>
              </div>
              {order.buyerPhone ? (
                <div>
                  <dt>Teléfono</dt>
                  <dd>{order.buyerPhone || '—'}</dd>
                </div>
              ) : null}
              {order.billingAddress ? (
                <div>
                  <dt>Facturación</dt>
                  <dd>{order.billingAddress || '—'}</dd>
                </div>
              ) : null}
            </dl>
            {readOnly && order.event.id ? (
              <p className={styles.readOnlyNote}>
                ¿Algún dato del comprador está mal o necesita reembolso?{' '}
                <Link href={`/events/${order.event.id}/conversation`}>Pídelo en Mensajes</Link> y lo resolvemos.
              </p>
            ) : null}
          </Section>

          {order.registration.length > 0 ? (
            <Section title="Registro" headingLevel="h2">
              <dl className={styles.metaList}>
                {order.registration.map((field) => (
                  <div key={field.label}>
                    <dt>{field.label}</dt>
                    <dd>{field.value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          ) : null}

          <Section title="Pago" headingLevel="h2">
            <dl className={styles.metaList}>
              <div>
                <dt>Boletos</dt>
                <dd>{money(order.subtotal ?? order.totalAmount, order.currency)}</dd>
              </div>
              {Number(order.fees) > 0 ? (
                <div>
                  <dt>Cargo por servicio</dt>
                  <dd>{money(order.fees ?? 0, order.currency)}</dd>
                </div>
              ) : null}
              {Number(order.taxAmount) > 0 ? (
                <div>
                  <dt>Impuestos</dt>
                  <dd>{money(order.taxAmount ?? 0, order.currency)}</dd>
                </div>
              ) : null}
              {Number(order.discountAmount) > 0 ? (
                <div>
                  <dt>Descuento</dt>
                  <dd>{money(order.discountAmount ?? 0, order.currency)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Total</dt>
                <dd className={styles.amount}>{money(order.totalAmount, order.currency)}</dd>
              </div>
              <div>
                <dt>Método</dt>
                <dd>{Number(order.totalAmount) === 0 ? 'Sin cobro' : paymentLabel(order.paymentMethod || order.payment?.method || '', '—') || '—'}</dd>
              </div>
              {order.payment && Number(order.totalAmount) > 0 ? (
                <div>
                  <dt>Estado</dt>
                  <dd>{paymentStatusLabel(/REFUNDED$/.test(order.status) ? order.status : order.payment.status)}</dd>
                </div>
              ) : null}
              {/* En efectivo la «pasarela» y su referencia son claves internas: no le sirven a nadie. */}
              {order.payment && !cash ? (
                <div>
                  <dt>Cobrado con</dt>
                  <dd>{paidWithLabel(order)}</dd>
                </div>
              ) : null}
              {order.payment?.externalId && !cash ? (
                <div>
                  <dt>Referencia</dt>
                  <dd>
                    <code className={styles.code}>{order.payment.externalId}</code>
                  </dd>
                </div>
              ) : null}
              {(order.payment?.brand || order.payment?.lastFourDigits) && (
                <div>
                  <dt>Tarjeta</dt>
                  <dd>
                    {order.payment.brand ?? 'Tarjeta'}
                    {order.payment.lastFourDigits
                      ? ` · •••• ${order.payment.lastFourDigits}`
                      : ''}
                  </dd>
                </div>
              )}
              {order.payment?.errorMessage && (
                <div>
                  <dt>Motivo</dt>
                  <dd className={styles.dangerText}>{order.payment.errorMessage}</dd>
                </div>
              )}
            </dl>
          </Section>

          <Section title="Venta" headingLevel="h2">
            <dl className={styles.metaList}>
              <div>
                <dt>Canal</dt>
                <dd>
                  <ChannelBadge channel={order.channel} />
                </dd>
              </div>
              {order.cashierName ? (
                <div>
                  <dt>Vendió</dt>
                  <dd>{order.cashierName}</dd>
                </div>
              ) : null}
              <div>
                <dt>Folio completo</dt>
                <dd>
                  <code className={styles.code}>{order.publicId}</code>
                </dd>
              </div>
              <div>
                <dt>Evento</dt>
                <dd>
                  {order.event.id || order.event.slug ? (
                    <Link href={`/events/${order.event.id ?? order.event.slug}`}>
                      {order.event.title}
                    </Link>
                  ) : (
                    order.event.title
                  )}
                </dd>
              </div>
            </dl>
          </Section>

          {flags.length > 0 ? (
          <Section
            title="Compra por revisar"
            headingLevel="h2"
          >
              <ul className={styles.fraudList}>
                {flags.map((flag) => (
                  <li key={flag.id} className={styles.fraudRow}>
                    <div className={styles.fraudHead}>
                      <Badge
                        tone={
                          fraudTone(flag.severity) === 'danger'
                            ? 'danger'
                            : fraudTone(flag.severity) === 'warning'
                              ? 'warning'
                              : 'info'
                        }
                        size="sm"
                        dot
                      >
                        {fraudSeverityLabel(flag.severity)}
                      </Badge>
                      <span className={styles.muted}>{fraudStatusLabel(flag.status)}</span>
                    </div>
                    <p>{fraudReason(flag.reason)}</p>
                    {flag.createdAt ? <small className={styles.muted}>{formatDateTime(flag.createdAt)}</small> : null}
                  </li>
                ))}
              </ul>
          </Section>
          ) : null}
        </aside>
      </div>

      <ConfirmActionModal
        open={intent !== null}
        title={
          intent === 'cancel'
            ? 'Cancelar compra'
            : intent === 'refund'
              ? 'Reembolsar la compra'
              : intent === 'complete-refund'
                ? 'Marcar el reembolso como hecho'
                : intent === 'withdraw-refund'
                ? 'Retirar la solicitud de reembolso'
                : intent === 'force-resend'
                  ? 'Forzar reenvío'
                  : intent === 'email'
                    ? 'Corregir correo del comprador'
                    : 'Reenviar correo'
        }
        description={
          intent === 'cancel'
            ? 'Los boletos apartados vuelven a la venta. No se puede deshacer.'
            : intent === 'refund'
              ? `Para ${buyerName(order.buyerName)}. Sus boletos dejan de servir en la puerta desde ahora.`
              : intent === 'complete-refund'
                ? 'Confirma que el dinero ya se devolvió desde el banco. Los boletos vuelven a la venta.'
                : intent === 'withdraw-refund'
                ? 'Hazlo solo si el dinero todavía no se devuelve. Los boletos vuelven a servir en la puerta.'
                : intent === 'force-resend'
                  ? `Esta persona ya entró. Se le mandarán otra vez los boletos a ${order.buyerEmail} y quedará en el historial.`
                  : intent === 'email'
                    ? hasBuyerEmail(order)
                      ? `Hoy los boletos están a nombre de ${order.buyerEmail}. El cambio queda en el historial.`
                      : 'Esta venta de mostrador se hizo sin correo. El cambio queda en el historial.'
                    : `Se mandarán otra vez los boletos a ${order.buyerEmail}.`
        }
        confirmLabel={
          intent === 'cancel'
            ? 'Cancelar compra'
            : intent === 'refund'
              ? `Devolver ${money(refund?.amount ?? 0, order.currency)}`
              : intent === 'complete-refund'
                ? 'Marcar como hecho'
                : intent === 'withdraw-refund'
                ? 'Retirar solicitud'
                : intent === 'force-resend'
                  ? 'Forzar reenvío'
                  : intent === 'email'
                    ? 'Guardar correo'
                    : 'Reenviar'
        }
        tone={
          intent === 'cancel' || intent === 'refund' || intent === 'force-resend'
            ? 'danger'
            : 'primary'
        }
        busy={busy}
        onClose={() => {
          setIntent(null);
          setRefundTargetId(null);
          setBanorteRef('');
        }}
        onConfirm={() => void runConfirmedAction()}
      >
        {intent === 'email' && (
          <>
            <label className={styles.field}>
              <span>Correo correcto</span>
              <input
                type="email"
                required
                maxLength={254}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nombre@correo.com"
                autoComplete="off"
                autoFocus
              />
            </label>
            {canResendEmail(order) ? (
              <label className={styles.checkField}>
                <input type="checkbox" checked={resendToNew} onChange={(e) => setResendToNew(e.target.checked)} />
                <span>Enviar los boletos al correo nuevo</span>
              </label>
            ) : null}
          </>
        )}
        {intent === 'refund' && options && refund && (
          <>
            {options.forcedReason ? (
              <p className={styles.refundWhy}>
                {options.forcedReason === 'EVENT_CANCELLED'
                  ? 'El evento se canceló: se devuelve todo, también el cargo por servicio.'
                  : 'Se cobró y no hubo boletos que entregar: se devuelve todo, también el cargo por servicio.'}
              </p>
            ) : (
              <fieldset className={styles.refundReasons}>
                <legend>Motivo</legend>
                {REFUND_REASONS.map((option) => (
                  <label key={option.value} className={styles.refundReason}>
                    <input
                      type="radio"
                      name="refund-reason"
                      checked={refundReason === option.value}
                      onChange={() => setRefundReason(option.value)}
                    />
                    <span>
                      <b>{option.label}</b>
                      <small>{option.hint}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            <dl className={styles.refundSum}>
              <div>
                <dt>Se devuelve</dt>
                <dd>{money(refund.amount, order.currency)}</dd>
              </div>
              {refund.fee > 0 ? (
                <div>
                  <dt>Cargo por servicio</dt>
                  <dd>
                    {refund.withFee ? 'Incluido' : `No se devuelve: ${money(refund.fee, order.currency)}`}
                  </dd>
                </div>
              ) : null}
            </dl>
            {order.channel === 'TAQUILLA' ? (
              <p className={styles.refundWhy}>
                {String(order.paymentMethod).toUpperCase() === 'CASH'
                  ? 'Pagó en efectivo: entrégale el dinero en la caja que lo cobró. Si ese turno sigue abierto, su corte ya lo descuenta.'
                  : 'Pagó en la terminal de la taquilla: haz también la devolución en esa terminal. El sistema no la manda.'}
              </p>
            ) : null}
            <label className={styles.field}>
              <span>Nota (opcional)</span>
              <input
                type="text"
                maxLength={300}
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                autoComplete="off"
              />
            </label>
          </>
        )}
        {intent === 'complete-refund' && (
          <label className={styles.field}>
            <span>Referencia del banco (opcional)</span>
            <input
              type="text"
              value={banorteRef}
              onChange={(e) => setBanorteRef(e.target.value)}
              placeholder="La que da el banco"
              autoComplete="off"
            />
          </label>
        )}
      </ConfirmActionModal>
    </div>
  );
}
