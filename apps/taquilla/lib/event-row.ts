import { eventDay } from './event-time';

export type EventOffer = {
  id: string;
  name?: string;
  zone?: string;
  basePrice: string | number;
  /** Precio final por forma de pago: manda sobre basePrice. */
  prices?: { CASH?: number; CARD?: number };
  remainingQuantity?: number;
  isAvailable?: boolean;
};

export type EventRow = {
  id: string;
  title: string;
  startsAt: string;
  timezone?: string | null;
  image?: string | null;
  bannerImage?: string | null;
  venue: { name: string };
  offers?: EventOffer[];
  /** Ventana de venta: antes de abrir, el servidor rechaza el cobro. */
  sale?: { state?: string; canPurchase?: boolean; requiresCode?: boolean; nextChangeAt?: string | null } | null;
};

export function ventaHref(eventId: string, comp = false): string {
  const q = new URLSearchParams({ eventId });
  if (comp) q.set('comp', '1');
  return `/venta?${q.toString()}`;
}

/** «Desde» es la zona a la venta más barata; «disponibles» suma todas las zonas (null si alguna no lleva cuenta). */
export function eventStock(event: EventRow): { from: number; remaining: number | null } {
  const offers = (event.offers ?? []).filter((o) => o.isAvailable !== false);
  const prices = offers
    .flatMap((o) => (o.prices ? [o.prices.CASH, o.prices.CARD] : [Number(o.basePrice)]))
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
  const counted = offers.length > 0 && offers.every((o) => typeof o.remainingQuantity === 'number');
  return {
    from: prices.length ? Math.min(...prices) : 0,
    remaining: counted ? offers.reduce((sum, o) => sum + (o.remainingQuantity ?? 0), 0) : null,
  };
}

/** Si la venta aún no abre, cuándo abre; null si ya se puede cobrar. */
export function opensAt(event: EventRow): Date | null {
  const { sale } = event;
  if (sale?.state !== 'ANNOUNCED' || sale.canPurchase !== false || sale.requiresCode || !sale.nextChangeAt) return null;
  const date = new Date(sale.nextChangeAt);
  return Number.isNaN(date.getTime()) || date.getTime() <= Date.now() ? null : date;
}

/** Se puede atender ahora: tiene zonas, le quedan lugares y ya abrió la venta. En cortesías decide el servidor. */
export function canSell(event: EventRow, comp = false): boolean {
  if (!comp && opensAt(event)) return false;
  const { remaining } = eventStock(event);
  return (event.offers ?? []).some((o) => o.isAvailable !== false) && (remaining === null || remaining > 0);
}

export function isToday(event: Pick<EventRow, 'startsAt' | 'timezone'>, now = new Date()): boolean {
  const d = new Date(event.startsAt);
  return !Number.isNaN(d.getTime()) && eventDay(d, event.timezone) === eventDay(now, event.timezone);
}

const METHOD_LABEL: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  CLIP: 'Clip',
  OXXO: 'OXXO',
  SPEI: 'Transferencia',
  COMP: 'Cortesía',
};

export function paymentLabel(method: string): string {
  return METHOD_LABEL[method.toUpperCase()] ?? 'Otro medio';
}

/** Primero lo que se puede vender hoy y luego lo que abre después; cada grupo, por fecha. */
export function sortForSale(events: EventRow[]): EventRow[] {
  return [...events].sort(
    (a, b) => Number(canSell(b, false)) - Number(canSell(a, false)) || +new Date(a.startsAt) - +new Date(b.startsAt),
  );
}
