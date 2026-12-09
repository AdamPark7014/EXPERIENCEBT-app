import { api } from '@/lib/api';

export type PaymentConfig = {
  gateway?: string;
  mode?: string;
  productionReady?: boolean;
  buyerNote?: string;
  validation?: { missing?: string[]; ready?: boolean };
};

/**
 * Compra online sólo con Mercado Pago configurado (token presente).
 * Gateway se fuerza a MP en terror; sin MP_ACCESS_TOKEN no se vende.
 */
export function onlineSalesOpen(cfg: PaymentConfig | null): boolean {
  if (cfg?.gateway !== 'MERCADOPAGO') return false;
  const missing = cfg.validation?.missing ?? [];
  return !missing.includes('MP_ACCESS_TOKEN');
}

/** Configuración de pagos del tenant; null si la API no responde (se trata como venta cerrada). */
export async function fetchPaymentConfig(): Promise<PaymentConfig | null> {
  try {
    return await api<PaymentConfig>('/payments/config');
  } catch {
    return null;
  }
}
