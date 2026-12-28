import { readableLabel } from './readable-label';

/** Métodos de pago en español: la API a veces manda la clave cruda (CASH). */
export const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  SPEI: 'Transferencia',
  OXXO: 'OXXO',
  COMP: 'Cortesía',
  CLIP: 'Clip',
  PAYPAL: 'PayPal',
  MERCADOPAGO: 'Mercado Pago',
  BANK_TRANSFER: 'Transferencia',
  TRANSFER: 'Transferencia',
};

export function paymentLabel(key: string, fallback?: string): string {
  return PAYMENT_LABEL[key?.toUpperCase?.() ?? ''] ?? fallback ?? key;
}

const GATEWAY_LABEL: Record<string, string> = {
  CENTUMPAY: 'CentumPay',
  MERCADOPAGO: 'Mercado Pago',
  BANORTE: 'Banorte',
  STRIPE: 'Stripe',
  CASH: 'Efectivo',
  CLIP: 'Clip',
  SPEI: 'Transferencia',
  OXXO: 'OXXO',
  DEMO: 'Prueba',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  COMPLETED: 'Cobrado',
  SUCCEEDED: 'Cobrado',
  PAID: 'Cobrado',
  APPROVED: 'Aprobado',
  PENDING: 'Pendiente',
  PROCESSING: 'En proceso',
  FAILED: 'Rechazado',
  DECLINED: 'Rechazado',
  CANCELLED: 'Cancelado',
  CANCELED: 'Cancelado',
  EXPIRED: 'Vencido',
  REFUNDED: 'Reembolsado',
  PARTIALLY_REFUNDED: 'Reembolso parcial',
};

/** Pasarela y estado del cobro en español (la API manda «CENTUMPAY» / «COMPLETED»). */
export function gatewayLabel(key: string | null | undefined): string {
  if (!key) return '—';
  return GATEWAY_LABEL[key.toUpperCase()] ?? key;
}

/** Con qué se pagó: en caja la pasarela siempre dice efectivo, aunque se haya cobrado con la terminal; ahí manda el medio. */
export function paidWithLabel(order: {
  channel?: string;
  paymentMethod?: string | null;
  payment?: { gateway: string } | null;
  totalAmount?: number | string;
}): string {
  if (order.totalAmount !== undefined && Number(order.totalAmount) === 0) return 'Cortesía';
  if (order.channel === 'TAQUILLA' && order.paymentMethod) return paymentLabel(order.paymentMethod);
  return gatewayLabel(order.payment?.gateway);
}

export function paymentStatusLabel(key: string | null | undefined): string {
  if (!key) return '';
  return PAYMENT_STATUS_LABEL[key.toUpperCase()] ?? key;
}

const COMP_REASON: Record<string, string> = { house: 'Cortesía', press: 'Cortesía de prensa', artist: 'Cortesía de artista' };

/** Quién compró, para leerse. La caja guarda «Taquilla» o «Comp · house» cuando no se escribió un nombre. */
export function buyerName(name: string | null | undefined): string {
  const raw = (name ?? '').trim();
  if (!raw) return 'Sin nombre';
  if (raw === 'Taquilla') return 'Venta en mostrador';
  const comp = /^Comp · (.+)$/.exec(raw);
  if (comp) return COMP_REASON[comp[1]!] ?? 'Cortesía';
  // Mayúsculas sostenidas del registro («JUAN PEREZ») se leen como nombre.
  return readableLabel(raw, false);
}
