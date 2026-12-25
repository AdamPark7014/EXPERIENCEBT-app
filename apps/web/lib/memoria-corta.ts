/**
 * Memoria breve del servidor de la tienda. Una misma página pide la ficha del cliente varias veces (diseño,
 * metadatos, contenido y pie) y muchas visitas llegan juntas: sin esto cada visita gastaba hasta 7 consultas a la
 * API y con unas 85 por minuto la API las rechazaba todas (25-12-2026).
 *
 * - Lo pedido hace menos de `frescoMs` se reutiliza y las peticiones simultáneas comparten una sola consulta.
 * - Si la consulta falla (`cargar` lanza), se sirve lo último bueno hasta `respaldoMs` en vez de una página vacía.
 */
export function memoriaCorta<T>({
  frescoMs,
  respaldoMs,
  maximo = 200,
  ahora = Date.now,
}: {
  frescoMs: number;
  respaldoMs: number;
  maximo?: number;
  ahora?: () => number;
}) {
  const guardado = new Map<string, { valor: T; at: number }>();
  const enCurso = new Map<string, Promise<T>>();
  /** Tras un fallo no se insiste en cada visita: se espera `frescoMs`. */
  const fallo = new Map<string, number>();

  return function leer(clave: string, cargar: () => Promise<T>): Promise<T> {
    const previo = guardado.get(clave);
    const edad = previo ? ahora() - previo.at : Infinity;
    if (previo && edad < frescoMs) return Promise.resolve(previo.valor);
    if (previo && edad < respaldoMs && ahora() - (fallo.get(clave) ?? -Infinity) < frescoMs) {
      return Promise.resolve(previo.valor);
    }
    const pendiente = enCurso.get(clave);
    if (pendiente) return pendiente;

    const nuevo = cargar()
      .then((valor) => {
        // El slug sale del dominio visitado: con tope, un barrido de subdominios no llena la memoria.
        guardado.delete(clave);
        if (guardado.size >= maximo) guardado.delete(guardado.keys().next().value as string);
        guardado.set(clave, { valor, at: ahora() });
        fallo.delete(clave);
        return valor;
      })
      .catch((error: unknown) => {
        if (previo && ahora() - previo.at < respaldoMs) {
          fallo.set(clave, ahora());
          return previo.valor;
        }
        throw error;
      })
      .finally(() => enCurso.delete(clave));
    enCurso.set(clave, nuevo);
    return nuevo;
  };
}
