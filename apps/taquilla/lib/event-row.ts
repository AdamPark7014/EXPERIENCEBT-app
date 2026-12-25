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
  venue: { name: string };
  offers?: EventOffer[];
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

export function isToday(startsAt: string, now = new Date()): boolean {
  const d = new Date(startsAt);
  return !Number.isNaN(d.getTime()) && d.toDateString() === now.toDateString();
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
