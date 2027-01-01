import { startOfMexicoDay } from '../../common/mexico-time';

export type ReportTiming = { frequency: string; weekday: number | null; hour: number };

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Día de la semana en México de una medianoche de México: 0 = domingo. */
const weekdayOf = (midnight: Date) => new Date(midnight.getTime() - 6 * HOUR_MS).getUTCDay();

/** El siguiente envío después de `after`, a la hora del centro de México. */
export function nextReportRun({ frequency, weekday, hour }: ReportTiming, after: Date): Date {
  for (let days = 0; ; days += 1) {
    const midnight = startOfMexicoDay(after, days);
    const run = new Date(midnight.getTime() + hour * HOUR_MS);
    if (run > after && (frequency !== 'WEEKLY' || weekdayOf(midnight) === (weekday ?? 1))) return run;
  }
}

/** Días completos de México: ayer, o los siete días anteriores a hoy. */
export function reportPeriod(frequency: string, now: Date): { from: Date; to: Date; label: string } {
  const today = startOfMexicoDay(now);
  const from = new Date(today.getTime() - (frequency === 'WEEKLY' ? 7 : 1) * DAY_MS);
  const to = new Date(today.getTime() - 1);
  const day = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', ...options }).format(date);
  const label =
    frequency === 'WEEKLY'
      ? `del ${day(from, { day: 'numeric', month: 'long' })} al ${day(to, { day: 'numeric', month: 'long' })}`
      : `del ${day(from, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}`;
  return { from, to, label };
}
