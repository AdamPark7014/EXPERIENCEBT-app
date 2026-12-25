/**
 * Tienda de un cliente con varios eventos a la venta.
 *
 * Una temporada puede juntar obras distintas: sus fechas no son «horarios» de lo mismo. Aquí se separa
 * lo que se compra (las fechas de ESTE evento) de los demás eventos, que se ofrecen por su nombre.
 */
type Fila = {
  id: string;
  slug: string;
  title?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
};

const nombre = (t?: string | null) => (t ?? '').trim().toLocaleLowerCase('es-MX');

/** Igual que la API: sin fecha de fin, sigue vigente 12 h después de empezar. */
function vigente(e: Fila, now: number): boolean {
  if (!e.startsAt) return false;
  return e.endsAt ? Date.parse(e.endsAt) >= now : Date.parse(e.startsAt) >= now - 12 * 60 * 60 * 1000;
}

export function separarEventos<T extends Fila>(
  actual: Pick<Fila, 'id' | 'title'>,
  filas: readonly T[],
  now = Date.now(),
): { fechas: T[]; otros: T[] } {
  const fechas = filas.filter((e) => e.id === actual.id || (nombre(e.title) === nombre(actual.title) && vigente(e, now)));
  const vistos = new Set([nombre(actual.title)]);
  const otros = filas.filter((e) => {
    const n = nombre(e.title);
    if (!n || vistos.has(n) || !vigente(e, now)) return false;
    vistos.add(n); // de cada evento, su próxima fecha (la lista llega en orden)
    return true;
  });
  return { fechas, otros };
}
