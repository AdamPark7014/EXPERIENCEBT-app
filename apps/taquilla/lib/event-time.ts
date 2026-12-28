/**
 * Las horas de un evento se escriben con la zona del evento, no con la del equipo de la caja: una computadora con otra
 * zona, o sin actualizar desde que se quitó el horario de verano, imprimía otra hora en el boleto.
 */
const zone = (timezone?: string | null): string => timezone || 'America/Mexico_City';

export function eventDate(date: Date, timezone: string | null | undefined, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleDateString('es-MX', { ...options, timeZone: zone(timezone) });
}

export function eventTime(date: Date, timezone?: string | null, hour: 'numeric' | '2-digit' = 'numeric'): string {
  return date.toLocaleTimeString('es-MX', { hour, minute: '2-digit', timeZone: zone(timezone) });
}

export function isEventMidnight(date: Date, timezone?: string | null): boolean {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone(timezone) }) === '00:00';
}

/** «2027-04-22» en la zona del evento, para comparar días. */
export function eventDay(date: Date, timezone?: string | null): string {
  return date.toLocaleDateString('en-CA', { timeZone: zone(timezone) });
}
