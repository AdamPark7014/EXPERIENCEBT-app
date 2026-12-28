import type { EventRow } from './platform-api';

/** En qué cajón vive un evento en las listas con arte (estilo Arta). */
export type EventPhase = 'current' | 'draft' | 'past' | 'archived';

export const PHASE_LABEL: Record<EventPhase, string> = {
  current: 'Actuales',
  draft: 'Borradores',
  past: 'Pasados',
  archived: 'Archivados',
};

const SIX_HOURS = 6 * 60 * 60 * 1000;

/** Cartel (vertical) primero para tarjetas; portada (horizontal) primero para cabeceras. */
export function eventArt(
  event: Pick<EventRow, 'image' | 'bannerImage'>,
  prefer: 'poster' | 'banner' = 'poster',
): string | null {
  return prefer === 'poster'
    ? event.image || event.bannerImage || null
    : event.bannerImage || event.image || null;
}

export function eventPhase(event: EventRow, now = Date.now()): EventPhase {
  if (typeof event.metadata?.archivedAt === 'string') return 'archived';
  const status = event.status.toUpperCase();
  if (status === 'COMPLETED' || status === 'CANCELLED') return 'past';
  const end = new Date(event.endsAt ?? event.startsAt).getTime();
  if (Number.isFinite(end) && end + SIX_HOURS < now) return 'past';
  if (status === 'DRAFT') return 'draft';
  return 'current';
}

/** Días de calendario en México: «mañana» es mañana aunque falten 10 horas. Negativo si ya pasó. */
export function calendarDaysTo(at: number, now = Date.now()): number {
  const day = (ms: number) =>
    Date.parse(new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }));
  return Math.round((day(at) - day(now)) / 86_400_000);
}

/** «Hoy», «Mañana» o «12 días». */
export function countdownText(days: number): string {
  if (days <= 0) return 'Hoy';
  return days === 1 ? 'Mañana' : `${days} días`;
}

export type NextMilestone = { event: EventRow; at: number; kind: 'sale' | 'event' | 'live' };

/**
 * El evento que sigue: por apertura de venta si está anunciada y no ha abierto; si no, por su fecha (misma regla que
 * las apps). No cuentan borradores, cancelados, terminados ni archivados.
 */
export function nextMilestone(events: readonly EventRow[], now = Date.now()): NextMilestone | null {
  let next: NextMilestone | null = null;
  for (const event of events) {
    if (eventPhase(event, now) !== 'current') continue;
    const starts = new Date(event.startsAt).getTime();
    if (!Number.isFinite(starts)) continue;
    const opens =
      event.sale?.reason === 'NOT_YET_ON_SALE' && event.sale.nextChangeAt
        ? new Date(event.sale.nextChangeAt).getTime()
        : NaN;
    const candidate: NextMilestone =
      starts <= now
        ? { event, at: now, kind: 'live' }
        : opens > now && opens < starts
          ? { event, at: opens, kind: 'sale' }
          : { event, at: starts, kind: 'event' };
    if (!next || candidate.at < next.at) next = candidate;
  }
  return next;
}

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Borrador',
  SCHEDULED: 'Programado',
  LIVE: 'A la venta',
  COMPLETED: 'Terminado',
  CANCELLED: 'Cancelado',
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status.toUpperCase()] ?? status;
}

/** ¿El público puede comprarlo ahora? Sin el dato (listas de puerta) vale la fase del evento. */
export function isOnSale(event: EventRow, now = Date.now()): boolean {
  return eventPhase(event, now) === 'current' && (event.sale?.canPurchase ?? true);
}

/** Estado del evento en una lista, con la venta real: nunca «Programado» si ya vende. */
export function eventStatusText(event: Pick<EventRow, 'status' | 'sale'>): string {
  const status = event.status.toUpperCase();
  if (event.sale && (status === 'LIVE' || status === 'SCHEDULED')) {
    if (event.sale.canPurchase) return 'A la venta';
    if (event.sale.reason === 'SALES_CLOSED') return 'Venta cerrada';
    if (event.sale.reason === 'NOT_YET_ON_SALE' && event.sale.nextChangeAt) {
      const day = new Date(event.sale.nextChangeAt)
        .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
        .replace('.', '');
      return `Venta abre ${day}`;
    }
  }
  return statusLabel(status);
}

export function formatEventDate(startsAt: string, endsAt?: string | null): string {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return 'Sin fecha';
  // Hora del evento (México), igual en cualquier navegador: antes salía «4:00 a.m.» con el reloj en UTC.
  const tz = 'America/Mexico_City';
  const ymd = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const day = (d: Date) =>
    d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz });
  if (endsAt) {
    const end = new Date(endsAt);
    if (!Number.isNaN(end.getTime()) && ymd(end) !== ymd(start)) {
      const sameYear = ymd(end).slice(0, 4) === ymd(start).slice(0, 4);
      const from = start.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        timeZone: tz,
        ...(sameYear ? {} : { year: 'numeric' }),
      });
      return `${from} al ${day(end)}`;
    }
  }
  return `${day(start)} · ${start.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: tz })}`;
}

export function money(value: number | string | null | undefined, decimals = 0): string {
  const raw = Number(value ?? 0);
  // Un residuo de centavos no se escribe «–$0.00».
  const n = Math.abs(raw) < 0.5 / 10 ** decimals ? 0 : raw;
  return n.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function count(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString('es-MX');
}

export const CHANNEL_LABEL: Record<string, string> = {
  WEB: 'En línea',
  TAQUILLA: 'Taquilla',
  BOX_OFFICE: 'Taquilla',
  POS: 'Taquilla',
  MOBILE: 'App',
  PARTNER: 'Socios',
  RESALE: 'Reventa',
  PHONE: 'Teléfono',
  COMP: 'Cortesía',
  API: 'Socios',
  ADMIN: 'Panel',
};

export function channelLabel(channel: string): string {
  return CHANNEL_LABEL[channel.toUpperCase()] ?? channel;
}

/** Montos grandes en corto para tarjetas: $3.04 M, $845 mil. */
export function moneyShort(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toLocaleString('es-MX', { maximumFractionDigits: 2 })} M`;
  if (Math.abs(n) >= 100_000) return `$${Math.round(n / 1000).toLocaleString('es-MX')} mil`;
  return money(n);
}

/**
 * Evento sin cobro (13-12-2026, Adam: «este evento fue gratis totalmente, hay que colocar esa parte»): registro con
 * gafetes, o todas sus zonas a $0, o compras que no sumaron dinero. En esos eventos no se enseñan tarjetas de dinero.
 */
export function isFreeEvent(r: {
  registration?: unknown;
  zones: ReadonlyArray<{ price: number }>;
  totals: { orders: number; gross: number };
}): boolean {
  if (r.registration) return true;
  if (r.zones.length > 0 && r.zones.every((z) => Number(z.price) === 0)) return true;
  return r.totals.orders > 0 && Number(r.totals.gross) === 0;
}
