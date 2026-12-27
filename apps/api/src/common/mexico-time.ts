/**
 * El servidor corre en UTC. Con `setHours(0)` o `getDate()` el día empezaba a las 6 p. m. de Puebla, y lo vendido
 * esa noche salía como venta del día siguiente (27-12-2026).
 *
 * El centro de México está en UTC-6 todo el año desde que quitó el horario de verano en octubre de 2022.
 */
const OFFSET_MS = 6 * 60 * 60 * 1000;

/** Medianoche de México del día de `ref`, más `days` días. */
export function startOfMexicoDay(ref: Date = new Date(), days = 0): Date {
  const local = new Date(ref.getTime() - OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days) + OFFSET_MS);
}

/** Domingo a medianoche de la semana de `ref`. */
export function startOfMexicoWeek(ref: Date = new Date()): Date {
  return startOfMexicoDay(ref, -new Date(ref.getTime() - OFFSET_MS).getUTCDay());
}

/** Día 1 a medianoche del mes de `ref`, más `months` meses. */
export function startOfMexicoMonth(ref: Date = new Date(), months = 0): Date {
  const local = new Date(ref.getTime() - OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, 1) + OFFSET_MS);
}

/** `date_trunc` por día, semana o mes de México. Solo con unidad y columna escritas en el código, nunca del usuario. */
export function mexicoTrunc(unit: string, column: string): string {
  return `(date_trunc('${unit}', ${column} - interval '6 hours') + interval '6 hours')`;
}
