/**
 * Event-local timezone for the estadístico and the Excel report.
 * America/Mexico_City stopped observing DST in 2022, so it is UTC-6 year-round.
 */
export const REPORT_TIME_ZONE = 'America/Mexico_City';

const fechaFmt = new Intl.DateTimeFormat('es-MX', {
  timeZone: REPORT_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const horaFmt = new Intl.DateTimeFormat('es-MX', {
  timeZone: REPORT_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** `25/08/2026` in America/Mexico_City. */
export function formatFechaMx(date: Date): string {
  return fechaFmt.format(date);
}

/** `14:30:05` (24h) in America/Mexico_City. */
export function formatHoraMx(date: Date): string {
  return horaFmt.format(date);
}

/** `25/08/2026 14:30:05` in America/Mexico_City. */
export function formatFechaHoraMx(date: Date): string {
  return `${formatFechaMx(date)} ${formatHoraMx(date)}`;
}

/** `20260825-1430` in America/Mexico_City — for report filenames. */
export function filenameStampMx(date: Date): string {
  const [dd, mm, yyyy] = formatFechaMx(date).split('/');
  const [hh, min] = formatHoraMx(date).split(':');
  return `${yyyy}${mm}${dd}-${hh}${min}`;
}
