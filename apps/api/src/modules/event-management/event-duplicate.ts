/**
 * «Igual que el anterior, pero en otra fecha» (idea 1 del comparativo con Palco4).
 * En Palco4 repetir un evento es rehacer evento, funciones, plantillas y canales. Aquí se copia
 * todo lo que es configuración y se recorre cada fecha lo mismo que se movió el inicio.
 * No se copia nada de ventas: boletos, órdenes, vendidos ni campañas con códigos.
 *
 * Lógica pura, sin Nest ni base: se prueba en event-duplicate.spec.ts.
 */

/** Claves de metadata que son historia del evento original, no configuración. */
const METADATA_DROP = new Set(['campaigns', 'duplicatedFrom', 'launchedAt', 'createdFrom', 'pausedOffers']);

export type DuplicateSource = {
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  doorsAt: Date | null;
  announceAt: Date | null;
  publishAt: Date | null;
  salesStartAt: Date | null;
  salesEndAt: Date | null;
  metadata: unknown;
  offers: Array<{ startDate: Date; endDate: Date; totalQuantity: number }>;
  salePhases: Array<{ startsAt: Date; endsAt: Date; code: string | null }>;
};

export type DuplicatePlan = {
  title: string;
  shiftMs: number;
  dates: {
    startsAt: Date;
    endsAt: Date | null;
    doorsAt: Date | null;
    announceAt: Date | null;
    publishAt: Date | null;
    salesStartAt: Date | null;
    salesEndAt: Date | null;
  };
  metadata: Record<string, unknown>;
  offers: Array<{ startDate: Date; endDate: Date; remainingQuantity: number }>;
  salePhases: Array<{ startsAt: Date; endsAt: Date; code: string | null }>;
  /** Avisos para quien duplica, en su idioma. */
  notes: string[];
};

function shift(d: Date | null, ms: number): Date | null {
  return d ? new Date(d.getTime() + ms) : null;
}

export function planDuplicate(
  source: DuplicateSource,
  opts: { startsAt: Date; title?: string; now?: Date },
): DuplicatePlan {
  const shiftMs = opts.startsAt.getTime() - source.startsAt.getTime();
  const now = opts.now ?? new Date();
  const notes: string[] = [];

  const meta =
    source.metadata && typeof source.metadata === 'object' && !Array.isArray(source.metadata)
      ? { ...(source.metadata as Record<string, unknown>) }
      : {};
  if (Array.isArray(meta.campaigns) && meta.campaigns.length) {
    notes.push('Las campañas y sus códigos no se copian: créelos de nuevo si aplican.');
  }
  for (const key of METADATA_DROP) delete meta[key];

  // La cuenta atrás de la venta se recorre igual que el evento; «Agotado» no se hereda.
  const sale = meta.saleSettings as Record<string, unknown> | undefined;
  if (sale && typeof sale === 'object') {
    const next: Record<string, unknown> = { ...sale };
    if (typeof sale.countdownTo === 'string') {
      const moved = shift(new Date(sale.countdownTo), shiftMs);
      next.countdownTo = moved ? moved.toISOString() : null;
    }
    if (sale.status === 'sold_out') {
      next.status = 'auto';
      next.statusText = '';
      notes.push('El original estaba «Agotado»; el nuevo queda en venta normal según sus fechas.');
    }
    meta.saleSettings = next;
  }

  const salePhases = source.salePhases.map((p) => ({
    startsAt: shift(p.startsAt, shiftMs)!,
    endsAt: shift(p.endsAt, shiftMs)!,
    code: p.code,
  }));
  if (salePhases.some((p) => p.endsAt < now)) {
    notes.push('Alguna fase de venta quedó en el pasado; revise las fechas en Ventas.');
  }

  const title = opts.title?.trim() || source.title;
  if (title === source.title) {
    notes.push('El título es el mismo que el original; cámbielo si el público debe distinguirlos.');
  }

  return {
    title,
    shiftMs,
    dates: {
      startsAt: opts.startsAt,
      endsAt: shift(source.endsAt, shiftMs),
      doorsAt: shift(source.doorsAt, shiftMs),
      announceAt: shift(source.announceAt, shiftMs),
      publishAt: shift(source.publishAt, shiftMs),
      salesStartAt: shift(source.salesStartAt, shiftMs),
      salesEndAt: shift(source.salesEndAt, shiftMs),
    },
    metadata: meta,
    offers: source.offers.map((o) => ({
      startDate: shift(o.startDate, shiftMs)!,
      endDate: shift(o.endDate, shiftMs)!,
      remainingQuantity: o.totalQuantity,
    })),
    salePhases,
    notes,
  };
}
