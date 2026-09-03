import { isoDateAttr } from '@/lib/format';

/** Evento-turno que se agrupa por día de calendario (zona México). */
export type SlotEvent = {
  id: string;
  startsAt: string;
  endsAt?: string | null;
  totalCapacity?: number | null;
  slug: string;
  remaining?: number | null;
};

export type DaySlots = {
  /** `YYYY-MM-DD` en America/Mexico_City. */
  dateKey: string;
  /** Primer turno del día — útil para etiquetas de fecha. */
  startsAt: string;
  slots: SlotEvent[];
};

function parseInstant(value: string): number | null {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Agrupa turnos por día civil mexicano y ordena horarios dentro de cada día.
 * Eventos sin `startsAt` válido se omiten.
 */
export function groupEventsByDay(events: readonly SlotEvent[]): DaySlots[] {
  const buckets = new Map<string, SlotEvent[]>();

  for (const event of events) {
    if (parseInstant(event.startsAt) == null) continue;
    const dateKey = isoDateAttr(event.startsAt);
    if (!dateKey) continue;
    const list = buckets.get(dateKey);
    if (list) list.push(event);
    else buckets.set(dateKey, [event]);
  }

  const days: DaySlots[] = [];
  for (const [dateKey, slots] of buckets) {
    slots.sort((a, b) => (parseInstant(a.startsAt) ?? 0) - (parseInstant(b.startsAt) ?? 0));
    const first = slots[0];
    if (!first) continue;
    days.push({ dateKey, startsAt: first.startsAt, slots });
  }

  days.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return days;
}

export function slotIsSoldOut(event: Pick<SlotEvent, 'remaining'>): boolean {
  return event.remaining != null && Number.isFinite(event.remaining) && event.remaining <= 0;
}

/** Suma `remainingQuantity` de ofertas; `null` si ninguna cifra es conocida. */
export function remainingFromOffers(
  offers: readonly { remainingQuantity?: number | null }[] | null | undefined,
): number | null {
  if (!offers?.length) return null;
  let sum = 0;
  let known = false;
  for (const offer of offers) {
    const n = offer.remainingQuantity;
    if (n == null || !Number.isFinite(n)) continue;
    known = true;
    sum += n;
  }
  return known ? sum : null;
}

const HAUNT_SLUGS = new Set(['terror', 'terror-2026']);

/** Tenant o slug de temporada de turnos (Casa del Terror). */
export function isHauntTimedEntry(slug: string | null | undefined): boolean {
  const value = slug?.trim().toLowerCase() ?? '';
  if (!value) return false;
  if (HAUNT_SLUGS.has(value)) return true;
  return value.startsWith('terror-');
}
