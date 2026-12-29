/**
 * La orden que se mandó a pagar desde este navegador. Al crearla el carrito se vacía (los boletos ya son de la orden):
 * quien regresaba con «Atrás» leía «Primero elige tus boletos» con su pago a medias. Aquí se recuerda para retomarla.
 */
const KEY = 'ebt-pago-pendiente';
const VIVE_MS = 2 * 3_600_000;

export type PagoPendiente = {
  publicId: string;
  eventId: string;
  desde: number;
  /** Los apartados que ya son de esa orden: volver al pago con ellos no debe ofrecer pagarlos otra vez. */
  holdIds?: string[];
};

export function recordarPago(publicId: string, eventId: string, holdIds: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ publicId, eventId, holdIds, desde: Date.now() } satisfies PagoPendiente));
  } catch {
    // Navegación privada: el pago sigue; solo no se puede ofrecer retomarlo.
  }
}

export function pagoRecordado(): PagoPendiente | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PagoPendiente | null;
    if (!p?.publicId || !/^[\w-]{8,64}$/.test(p.publicId) || Date.now() - p.desde > VIVE_MS) return null;
    return p;
  } catch {
    return null;
  }
}

export const yaEnUnaOrden = (holdIds: string[]): boolean => {
  const suyos = pagoRecordado()?.holdIds ?? [];
  return holdIds.some((id) => suyos.includes(id));
};

export function olvidarPago(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento no hay nada que olvidar.
  }
}
