/**
 * Lo que el comprador ya escribió y la llave de su intento de pago, solo en esta pestaña: «Atrás» o recargar borraba el
 * nombre y el correo, y mandaba el mismo pago con otra llave.
 */
const DATOS = 'ebt-comprador';
const INTENTO = 'ebt-intento';

export type Comprador = { name: string; email: string };
export type Intento = { seed: string; key: string };

function lee<T>(clave: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(clave) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function guarda(clave: string, valor: unknown): void {
  try {
    if (valor) sessionStorage.setItem(clave, JSON.stringify(valor));
    else sessionStorage.removeItem(clave);
  } catch {
    // Navegación privada sin almacenamiento: se escribe otra vez, como antes.
  }
}

export const compradorGuardado = () => lee<Comprador>(DATOS);
export const guardaComprador = (c: Comprador) => guarda(DATOS, c.name || c.email ? c : null);
export const intentoGuardado = () => lee<Intento>(INTENTO);
export const guardaIntento = (i: Intento | null) => guarda(INTENTO, i);
