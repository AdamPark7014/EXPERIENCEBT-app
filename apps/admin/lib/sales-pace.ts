/**
 * Ritmo de venta (capataz 19-12, función que tienen Ticketmaster One y Tixr): boletos por día en los últimos
 * 7 días con calendario (los días sin venta cuentan como cero) y, a ese ritmo, cuándo se agota frente a la
 * fecha del evento. Con datos del propio reporte, sin llamada extra.
 */
export function salesPace(
  byDay: ReadonlyArray<{ date: string; tickets: number }>,
  available: number,
  startsAt: string,
  now: number,
): { perDay: number; text: string } | null {
  if (byDay.length === 0) return null;
  const DAY = 86_400_000;
  const since = now - 7 * DAY;
  const last7 = byDay
    .filter((d) => new Date(`${d.date}T12:00:00`).getTime() >= since)
    .reduce((a, d) => a + d.tickets, 0);
  const perDay = last7 / 7;
  if (perDay <= 0) return { perDay: 0, text: 'Sin ventas en los últimos 7 días' };
  if (available <= 0) return { perDay, text: 'Agotado' };
  const daysToSellOut = Math.ceil(available / perDay);
  const daysToEvent = Math.ceil((new Date(startsAt).getTime() - now) / DAY);
  if (daysToEvent > 0 && daysToSellOut <= daysToEvent) {
    const at = new Date(now + daysToSellOut * DAY).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    return { perDay, text: `A este ritmo se agota el ${at.replace('.', '')}` };
  }
  if (daysToEvent > 0) {
    const raw = ((perDay * daysToEvent) / available) * 100;
    const share = raw < 1 ? 'menos de 1%' : `${Math.min(99, Math.round(raw))}%`;
    const needed = Math.ceil(available / daysToEvent).toLocaleString('es-MX');
    return { perDay, text: `A este ritmo vendes ${share} de lo que queda; para agotar hacen falta ${needed} al día` };
  }
  return { perDay, text: 'Promedio de los últimos 7 días' };
}
