/**
 * Lecturas públicas que se comparten un instante entre todas las visitas (solo en el servidor de la tienda).
 *
 * Al abrir la venta cada página pedía tres veces lo mismo a la API: con mil personas, tres mil consultas iguales en
 * segundos. Aquí salen una vez y las demás esperan esa misma respuesta. Quien aparta un boleto siempre va directo.
 */
const DURA_MS = 1_500;
const MAXIMO = 500;

type Copia = { hasta: number; pedido: Promise<unknown> };
const copias = new Map<string, Copia>();

/** La primera hora por venir en la que cambia una venta: pasada esa hora, la copia ya dice algo falso. */
export function proximoCambio(dato: unknown, ahora: number): number {
  let cuando = Number.POSITIVE_INFINITY;
  const ve = (x: unknown, hondo: number) => {
    if (!x || typeof x !== 'object' || hondo > 4) return;
    if (Array.isArray(x)) return x.forEach((y) => ve(y, hondo + 1));
    const { sale } = x as { sale?: { nextChangeAt?: unknown; countdownTo?: unknown } | null };
    for (const hora of [sale?.nextChangeAt, sale?.countdownTo]) {
      const t = typeof hora === 'string' ? Date.parse(hora) : NaN;
      if (t > ahora) cuando = Math.min(cuando, t);
    }
    for (const y of Object.values(x)) if (Array.isArray(y)) ve(y, hondo + 1);
  };
  ve(dato, 0);
  return cuando;
}

export async function copiaCorta<T>(llave: string, pide: () => Promise<T>): Promise<T> {
  const ahora = Date.now();
  let copia = copias.get(llave);
  if (!copia || copia.hasta <= ahora) {
    if (copias.size >= MAXIMO) {
      for (const [k, c] of copias) if (c.hasta <= ahora) copias.delete(k);
      if (copias.size >= MAXIMO) copias.clear();
    }
    const nueva: Copia = { hasta: Number.POSITIVE_INFINITY, pedido: pide() };
    copia = nueva;
    copias.set(llave, nueva);
    nueva.pedido.then(
      (dato) => {
        nueva.hasta = Math.min(ahora + DURA_MS, proximoCambio(dato, ahora));
      },
      () => {
        if (copias.get(llave) === nueva) copias.delete(llave); // un error no se reparte a los que siguen
      },
    );
  }
  // Cada página recibe el suyo: si una lo ordena o lo recorta, no se lo cambia a las demás.
  return structuredClone(await copia.pedido) as T;
}
