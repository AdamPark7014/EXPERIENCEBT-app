/** Métodos de pago en español: la API a veces manda la clave cruda (CASH). */
export const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  SPEI: 'Transferencia',
  OXXO: 'OXXO',
  COMP: 'Cortesía',
};

export function paymentLabel(key: string, fallback?: string): string {
  return PAYMENT_LABEL[key?.toUpperCase?.() ?? ''] ?? fallback ?? key;
}
