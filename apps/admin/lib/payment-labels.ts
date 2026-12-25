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

export function paymentStatusLabel(key: string | null | undefined): string {
  if (!key) return '';
  return PAYMENT_STATUS_LABEL[key.toUpperCase()] ?? key;
}
