import type { TimelineItem, TimelineTone } from '@boletera/ui/src/components/Timeline';
import type { AuditEntry } from '@/lib/queries/audit';
import { paymentLabel } from '@/lib/payment-labels';
import { entryDetail } from '../../settings/audit/_lib/detail';
import { actionTopic, entryLabel, isSensitive } from '../../settings/audit/_lib/labels';
import { channelLabel, formatDateTime, money } from './format';
import type { OrderDetailView, OrderFraudFlag } from './types';

const REFUND_TITLE: Record<string, string> = {
  PENDING: 'Reembolso pendiente',
  PROCESSING: 'Reembolso en proceso',
  COMPLETED: 'Reembolso hecho',
  FAILED: 'El reembolso no se hizo',
  REJECTED: 'Reembolso rechazado',
  CANCELLED: 'Reembolso cancelado',
};

const time = (value: string | null | undefined) => (value ? +new Date(value) : 0);

/**
 * Lo que le pasó a la compra, en un solo hilo: sus fechas propias y lo que alguien hizo sobre ella, con nombre.
 * Pagar al momento es un paso, no tres renglones con la misma hora.
 */
export function buildOrderTimeline(
  order: OrderDetailView,
  audit: readonly AuditEntry[] = [],
): TimelineItem[] {
  const items: TimelineItem[] = [];
  const did = (...actions: string[]) => audit.some((entry) => actions.includes(entry.action));
  const paidAt = order.completedAt;
  const free = Number(order.totalAmount) === 0;
  const instant = Boolean(paidAt) && Math.abs(time(paidAt) - time(order.createdAt)) < 60_000;

  if (!instant) {
    items.push({
      id: 'created',
      title: 'Compra iniciada',
      description: channelLabel(order.channel),
      timestamp: order.createdAt,
      tone: 'neutral',
    });
  }

  if (paidAt) {
    items.push({
      id: 'completed',
      title: free ? 'Boletos entregados sin costo' : 'Compra pagada',
      description: [
        instant ? channelLabel(order.channel) : null,
        free ? null : paymentLabel(order.paymentMethod || order.payment?.method || '', ''),
        free ? null : money(order.totalAmount, order.currency),
      ]
        .filter(Boolean)
        .join(' · '),
      timestamp: paidAt,
      tone: 'success',
    });
  } else if (order.status === 'PENDING') {
    items.push({
      id: 'waiting',
      title: 'Esperando el pago',
      timestamp: order.payment?.createdAt ?? order.createdAt,
      tone: 'warning',
      current: true,
    });
  }

  for (const refund of order.refunds) {
    // Quién lo pidió ya sale del registro; repetirlo como «pendiente» eran dos renglones de lo mismo.
    if (refund.status === 'PENDING' && did('ORDER_REFUND_REQUESTED')) continue;
    items.push({
      id: `refund-${refund.id}`,
      title: REFUND_TITLE[refund.status] ?? 'Reembolso',
      description: [money(refund.amount, order.currency), refund.notes].filter(Boolean).join(' · '),
      timestamp: refund.processedAt ?? refund.requestedAt,
      tone: refund.status === 'COMPLETED' ? 'info' : refund.status === 'PENDING' ? 'warning' : 'danger',
    });
  }

  if (order.refundedAt && !order.refunds.some((refund) => refund.status === 'COMPLETED')) {
    items.push({ id: 'refunded', title: 'Compra reembolsada', timestamp: order.refundedAt, tone: 'neutral' });
  }

  if (order.status === 'CANCELLED' && !did('ORDER_CANCELLED', 'pos.void')) {
    items.push({
      id: 'cancelled',
      title: 'Compra cancelada',
      timestamp: order.updatedAt ?? order.createdAt,
      tone: 'danger',
    });
  }

  if (order.status === 'FAILED') {
    items.push({
      id: 'failed',
      title: order.refundOptions ? 'Se cobró sin boletos que entregar' : 'El pago no pasó',
      description: order.payment?.errorMessage ?? undefined,
      timestamp: order.updatedAt ?? order.createdAt,
      tone: 'danger',
    });
  }

  for (const entry of audit) {
    // Lo que ya cuentan las fechas de la compra y los pasos internos no se repiten.
    if (OWN_STEPS.has(entry.action) || actionTopic(entry.action) === 'system') continue;
    items.push({
      id: `audit-${entry.id}`,
      title: OWN_LABEL[entry.action] ?? entryLabel(entry),
      description: [entry.userName, entryDetail(entry)].filter(Boolean).join(' · ') || undefined,
      timestamp: entry.createdAt,
      tone: isSensitive(entry) ? 'warning' : 'neutral',
    });
  }

  return items.sort((a, b) => time(String(a.timestamp ?? '')) - time(String(b.timestamp ?? '')));
}

/** Dentro de la compra ya se sabe de cuál se habla. */
const OWN_LABEL: Record<string, string> = {
  ORDER_BUYER_EMAIL_UPDATED: 'Cambió el correo del comprador',
  'pos.order.buyer_email_updated': 'Cambió el correo del comprador',
  ORDER_CANCELLED: 'Canceló la compra',
  'pos.void': 'Anuló la compra',
};

const OWN_STEPS = new Set([
  'order.completed',
  'payment.order.completed',
  'payment.order.failed',
  'pos.checkout',
  'REFUND_MANUAL_COMPLETED',
  'fraud.flag.created',
]);

/** Registros de esta compra dentro de la lista de la organización. */
export function orderAuditEntries(
  entries: readonly AuditEntry[],
  orderId: string,
  publicId: string,
): AuditEntry[] {
  return entries.filter(
    (entry) =>
      entry.entityId === orderId || entry.entityId === publicId || entry.metadata?.publicId === publicId,
  );
}

const SEVERITY: Record<string, string> = { LOW: 'Riesgo bajo', MEDIUM: 'Riesgo medio', HIGH: 'Riesgo alto', CRITICAL: 'Riesgo muy alto' };
const FLAG_STATUS: Record<string, string> = {
  FLAGGED: 'Por revisar',
  OPEN: 'Por revisar',
  INVESTIGATING: 'En revisión',
  RESOLVED: 'Revisada',
  FALSE_POSITIVE: 'Descartada',
};

export const fraudSeverityLabel = (severity: string) => SEVERITY[severity.toUpperCase()] ?? 'Por revisar';
export const fraudStatusLabel = (status: string) => FLAG_STATUS[status.toUpperCase()] ?? 'Por revisar';

/** El motivo se guarda en inglés; aquí se dice en español. Lo que escribió una persona pasa tal cual. */
export function fraudReason(reason: string): string {
  const orders = /^(\d+) orders in last 5 minutes$/.exec(reason);
  if (orders) return `${orders[1]} compras en 5 minutos`;
  const declined = /^(\d+) declined payment attempts in 7 days$/.exec(reason);
  if (declined) return `${declined[1]} pagos rechazados en 7 días`;
  const large = /^Large order amount: ([\d.]+)$/.exec(reason);
  if (large) return `Compra de monto alto: ${money(large[1])}`;
  const known: Record<string, string> = {
    'Duplicate purchase for same event': 'Ya había comprado para este mismo evento',
    'Unusual geographic location': 'Compró desde un lugar poco habitual',
    'Suspicious device fingerprint': 'Compró desde un equipo sospechoso',
    'Unverified email address': 'No ha confirmado su correo',
  };
  return known[reason] ?? reason;
}

export function fraudTone(severity: string): TimelineTone {
  const s = severity.toUpperCase();
  if (s === 'CRITICAL' || s === 'HIGH') return 'danger';
  if (s === 'MEDIUM') return 'warning';
  return 'info';
}

export function orderFraudFlags(
  flags: readonly OrderFraudFlag[],
  orderId: string,
): OrderFraudFlag[] {
  return flags.filter((flag) => flag.orderId === orderId);
}

export function describeSeat(ticket: {
  section: string | null;
  row: string | null;
  seatNumber: string | null;
}): string {
  // «B» y «9» solos no se entienden; si ya vienen con palabra («Mesa 4») se dejan igual.
  const short = (value: string | null, word: string) =>
    value && /^[\p{L}\d]{1,4}$/u.test(value) ? `${word} ${value}` : value;
  const parts = [ticket.section, short(ticket.row, 'fila'), short(ticket.seatNumber, 'asiento')].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Sin asiento asignado';
}

export { formatDateTime };
