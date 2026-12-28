import { aperturaDeVenta } from './format';
import { ApiError, api } from '@/lib/api';

export type PaymentConfig = {
  gateway?: string;
  /** La pasarela de ESTA tienda puede cobrar (cualquier proveedor). */
  onlineSales?: boolean;
  mode?: string;
  /** true solo en tiendas sin cobro real (modo demo de la API). */
  demo?: boolean;
  productionReady?: boolean;
  buyerNote?: string;
  validation?: { missing?: string[]; ready?: boolean };
};

/**
 * Compra online sólo con Mercado Pago configurado (token presente).
 * Gateway se fuerza a MP en terror; sin MP_ACCESS_TOKEN no se vende.
 */
export function onlineSalesOpen(cfg: PaymentConfig | null): boolean {
  // La API ya responde por tienda: cada evento abre con SU pasarela.
  if (typeof cfg?.onlineSales === 'boolean') return cfg.onlineSales;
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

/**
 * ¿La tienda puede ofrecer «Comprar»? Hace falta pasarela lista Y un evento publicado con su venta abierta.
 * En borrador la API responde 404: sin esto la tienda invitaba a comprar y /boletos daba error.
 */
export async function storeSalesOpen(eventSlug: string | null | undefined): Promise<boolean> {
  return (await storeSale(eventSlug)).salesOpen;
}

type VentaDeEvento = { state?: string; canPurchase?: boolean; nextChangeAt?: string | null };

/** «15 de enero, 10 a. m.» si el evento está anunciado y su venta tiene fecha; si no, vacío. */
export function abreVenta(sale: VentaDeEvento | null | undefined): string {
  return sale?.canPurchase === false && sale.state === 'ANNOUNCED' ? aperturaDeVenta(sale.nextChangeAt) : '';
}

/** Lo mismo y, además, si el evento todavía no se publica (`pronto`) o cuándo abre su venta (`abre`). */
export async function storeSale(eventSlug: string | null | undefined): Promise<{ salesOpen: boolean; pronto: boolean; abre: string }> {
  let pronto = false;
  let abre = '';
  const [cfg, puede] = await Promise.all([
    fetchPaymentConfig(),
    eventSlug
      ? api<{ sale?: VentaDeEvento | null }>(`/discovery/events/${eventSlug}?lite=1`)
          .then((e) => {
            abre = abreVenta(e.sale);
            return e.sale?.canPurchase !== false;
          })
          .catch((e: unknown) => {
            pronto = e instanceof ApiError && e.status === 404;
            return !pronto;
          })
      : Promise.resolve(true),
  ]);
  return { salesOpen: puede && onlineSalesOpen(cfg), pronto, abre };
}

/** ¿Quien compró puede pasar su boleto a otra persona? Lo decide cada evento; sin respuesta no se promete. */
export async function seTransfiere(eventSlug: string | null | undefined): Promise<boolean> {
  if (!eventSlug) return false;
  try {
    const e = await api<{ transferAllowed?: boolean; nonTransferable?: boolean }>(`/discovery/events/${eventSlug}?lite=1`);
    return e.transferAllowed === true && !e.nonTransferable;
  } catch {
    return false;
  }
}
