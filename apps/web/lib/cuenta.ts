import { isOrderToken } from './order-access';
import type { OrderListItem, OrderTicket, TicketTransfer } from './storefront-types';

/**
 * Lo que la cuenta decide con lo que manda la API, y la copia que deja en el teléfono para abrir sin señal.
 * La copia lleva a quién pertenece y se borra al cerrar sesión (`clearSession`).
 */
export const CUENTA_KEY = 'ebt-cuenta';

export type CopiaDeCuenta = { userId: string; orders: OrderListItem[] };

export function leerCuenta(userId: string | undefined): OrderListItem[] | null {
  if (!userId) return null;
  try {
    const copia = JSON.parse(localStorage.getItem(CUENTA_KEY) ?? 'null') as CopiaDeCuenta | null;
    return copia?.userId === userId && Array.isArray(copia.orders) ? copia.orders : null;
  } catch {
    return null;
  }
}

export function guardarCuenta(userId: string | undefined, orders: OrderListItem[]): void {
  if (!userId) return;
  // Sin el código de cada boleto: aquí solo hace falta para listarlos, el QR sale de la página de la orden.
  const sinCodigos = orders.map((o) => ({
    ...o,
    items: o.items?.map((i) => ({ ...i, tickets: i.tickets?.map((t) => ({ ...t, code: '' })) })),
  }));
  try {
    localStorage.setItem(CUENTA_KEY, JSON.stringify({ userId, orders: sinCodigos } satisfies CopiaDeCuenta));
  } catch {
    // Navegación privada o sin espacio: la cuenta sigue funcionando con red.
  }
}

/** Con reembolso parcial los boletos siguen entrando. */
export function conBoletos(status: string): boolean {
  return status === 'COMPLETED' || status === 'PARTIALLY_REFUNDED';
}

/** Código del enlace que llega por correo cuando alguien manda un boleto: `/cuenta?transfer=…`. */
export function codigoDeEnvio(ruta: string | null): string {
  return ruta?.startsWith('/cuenta?') ? (new URLSearchParams(ruta.slice('/cuenta?'.length)).get('transfer')?.trim() ?? '') : '';
}

export function lugarDelBoleto(t: Pick<OrderTicket, 'section' | 'row' | 'seatNumber'>): string | null {
  const partes = [t.section, t.row ? `Fila ${t.row}` : null, t.seatNumber ? `Asiento ${t.seatNumber}` : null].filter(Boolean);
  return partes.length ? partes.join(' · ') : null;
}

/** Un envío sin aceptar vence a los 7 días aunque la API todavía lo dé por pendiente. */
export function estadoDelEnvio(t: Pick<TicketTransfer, 'status' | 'expiresAt'>, ahora: number = Date.now()): string {
  return t.status === 'PENDING' && t.expiresAt && new Date(t.expiresAt).getTime() <= ahora ? 'EXPIRED' : t.status;
}

export type BoletoPorEnviar = { id: string; etiqueta: string };

/**
 * Los boletos que sí se pueden enviar: activos, de eventos que lo permiten y sin un envío en camino. Se nombran por
 * su lugar; varios iguales de General se numeran («General · boleto 2 de 3») en vez de enseñar su código.
 */
export function boletosPorEnviar(orders: OrderListItem[], enviados: TicketTransfer[], ahora: number = Date.now()): BoletoPorEnviar[] {
  const enCamino = new Set(enviados.filter((t) => estadoDelEnvio(t, ahora) === 'PENDING').map((t) => t.ticket.id));
  const lista = orders
    .filter((o) => conBoletos(o.status) && o.event.transferable !== false && o.event.status !== 'CANCELLED')
    .flatMap((o) =>
      (o.items ?? [])
        .flatMap((i) => i.tickets ?? [])
        .filter((t) => t.id && !enCamino.has(t.id) && (!t.status || t.status === 'SOLD'))
        .map((t) => ({ id: t.id as string, etiqueta: [o.event.title, lugarDelBoleto(t)].filter(Boolean).join(' · ') })),
    );
  const iguales = new Map<string, number>();
  for (const b of lista) iguales.set(b.etiqueta, (iguales.get(b.etiqueta) ?? 0) + 1);
  const vistos = new Map<string, number>();
  return lista.map((b) => {
    const total = iguales.get(b.etiqueta) ?? 1;
    if (total === 1) return b;
    const n = (vistos.get(b.etiqueta) ?? 0) + 1;
    vistos.set(b.etiqueta, n);
    return { id: b.id, etiqueta: `${b.etiqueta} · boleto ${n} de ${total}` };
  });
}

/**
 * La cuenta junta las compras de todas las tiendas, pero cada tienda solo abre las suyas (la API resuelve el cliente
 * por dominio) y la sesión no pasa de un dominio a otro: la compra de otra tienda se abre allá, con su llave.
 */
export function enlaceDeOrden(o: Pick<OrderListItem, 'publicId' | 'host' | 'capabilityToken'>, hostActual: string): string {
  const ruta = `/orders/${o.publicId}`;
  if (!esDeOtraTienda(o, hostActual)) return ruta;
  const llave = isOrderToken(o.capabilityToken) ? `?token=${encodeURIComponent(o.capabilityToken)}` : '';
  return `https://${o.host}${ruta}${llave}`;
}

export function esDeOtraTienda(o: Pick<OrderListItem, 'host'>, hostActual: string): boolean {
  const raiz = (h: string) => h.split('.').slice(1).join('.');
  return Boolean(o.host && hostActual && o.host !== hostActual && raiz(o.host) === raiz(hostActual));
}
