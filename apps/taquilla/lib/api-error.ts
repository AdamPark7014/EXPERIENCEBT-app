/**
 * Errores en español para la taquilla (Adam 16-12-2026: nada en inglés frente al cajero).
 * El API todavía responde varios mensajes en inglés; aquí se traducen los conocidos, las
 * fechas ISO se escriben como fecha local y lo técnico se cambia por una frase que diga qué hacer.
 */

import { mensajeEnIngles } from '@boletera/shared';

/**
 * El API manda el id interno del asiento («evento-…-vip-prueba-A-1»). Al cajero se le dice la
 * fila y número del final («A-1»); si la venta conoce el nombre de la sección lo antepone ella.
 */
function seatName(id: string): string {
  const m = id.match(/([A-Za-z]{1,3})-?(\d{1,4})$/);
  return m ? `${m[1]!.toUpperCase()}-${m[2]}` : id;
}

type Rule = [RegExp, string | ((m: RegExpMatchArray) => string)];

const RULES: Rule[] = [
  [/rate limit exceeded|too many (requests|failed attempts)/i, 'Demasiados intentos seguidos. Espera un minuto e intenta de nuevo.'],
  [/^Seat (\S+) not available$/i, (m) => `El asiento ${seatName(m[1]!)} ya no está disponible. Elige otro.`],
  [/^Seat (\S+) held by another user$/i, (m) => `El asiento ${seatName(m[1]!)} lo está apartando otra caja. Elige otro.`],
  [/^Seat (\S+) could not be sold$/i, (m) => `No se pudo vender el asiento ${seatName(m[1]!)}. Elige otro.`],
  [/^Seats not in layout:/i, 'Esos asientos no están en el mapa publicado del evento. Pide que publiquen el mapa desde el panel.'],
  [/^Offer \S+ not available$/i, 'Ese tipo de boleto ya no está a la venta.'],
  [/^Maximum (\d+) seats per hold$/i, (m) => `Máximo ${m[1]} asientos por venta.`],
  [/^Not enough tickets( available)?$/i, 'Ya no quedan suficientes boletos de ese tipo.'],
  [/^(Invalid or expired holds|Some holds expired or missing|Hold expired or already converted|Hold not found)$/i, 'El apartado venció. Vuelve a elegir los boletos.'],
  [/^(Ticket conflict — retry|GA ticket conflict|Order was modified concurrently|Duplicate sale claim|Sale already in progress for this clientSaleId|Order is already being processed)$/i, 'Otra caja tocó esta venta al mismo tiempo. Intenta de nuevo.'],
  [/^Duplicate seatIds are not allowed$/i, 'Elegiste el mismo asiento dos veces.'],
  [/^(seatIds or offerId\+quantity required|seatIds required|holdIds or items required|quantity must be >= 1)$/i, 'Elige al menos un boleto.'],
  [/^(Event not found)$/i, 'No se encontró el evento.'],
  [/^(Order not found|Ticket or order not found)$/i, 'No se encontró la orden o el boleto.'],
  [/^(Offer not found|Could not resolve offer for hold|Hold\/offer mismatch)$/i, 'No se encontró ese tipo de boleto.'],
  [/^Seat map not found$/i, 'El evento no tiene mapa de asientos publicado.'],
  [/^Session already closed$/i, 'Este turno ya está cerrado.'],
  [/^(Active session required|Session not found)$/i, 'Abre un turno para vender.'],
  [/^Can only void sales from the current shift$/i, 'Solo puedes anular ventas de tu turno actual.'],
  [/^Cannot void order in status/i, 'Esta orden ya no se puede anular.'],
  [/^Order belongs to another cashier$/i, 'Esta orden es de otro cajero.'],
  [/^Only taquilla orders can be managed here$/i, 'Aquí solo se manejan ventas de taquilla.'],
  [/^(Completed order required|Order not completed)$/i, 'La orden todavía no está pagada.'],
  [/^Invalid drop amount$/i, 'Revisa el monto del retiro.'],
  [/^Invalid opening cash$/i, 'Revisa el fondo inicial de caja.'],
  [/^Manager PIN is not configured/i, 'Falta crear el PIN de gerente. Pide al gerente que lo cree en Ajustes con su cuenta.'],
  [/^PIN must be 4.8 digits$/i, 'El PIN lleva de 4 a 8 dígitos.'],
  [/^toCashierId is required$/i, 'Elige a quién le entregas la caja.'],
  [/^Offer required for exchange$/i, 'Elige el boleto nuevo para el cambio.'],
  [/^(Barcode required|Query required)$/i, 'Escribe o escanea algo para buscar.'],
  [/^(Terminal not found)$/i, 'Esta caja no está dada de alta. Pide ayuda al gerente.'],
  [/^Terminal is disabled$/i, 'Esta caja está desactivada. Pide ayuda al gerente.'],
  [/^Invalid credentials$/i, 'Correo o contraseña incorrectos.'],
  [/^(Authentication required|Authenticated user required|User required|Invalid refresh token|Refresh token rotated|Refresh token reuse detected)$/i, 'Tu sesión terminó. Vuelve a entrar.'],
  [/^(Organization access denied|Not allowed to view this order|Not your order|Forbidden.*)$/i, 'Tu usuario no tiene permiso para esto.'],
  [/^(Unauthorized)$/i, 'Tu sesión terminó. Vuelve a entrar.'],
  [/^(Failed to fetch|NetworkError|Load failed|fetch failed|Network error)/i, 'Sin conexión con el servidor. Revisa el internet e intenta de nuevo.'],
  [/^(Internal server error|Bad Gateway|Service Unavailable|Gateway Timeout)$/i, 'El servidor no respondió. Intenta de nuevo en un momento.'],
  [/^Aborted$/i, 'Se canceló la operación.'],
];

const ISO = /\b(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?\b/g;
const fmt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

/** Fechas ISO dentro de un texto, escritas como «16 dic 2026, 10:30». */
export function localizeDates(text: string): string {
  return text.replace(ISO, (whole) => {
    const d = new Date(whole);
    return Number.isNaN(d.getTime()) ? whole : fmt.format(d);
  });
}

function translateOne(msg: string): string {
  const text = msg.trim();
  for (const [re, out] of RULES) {
    const m = text.match(re);
    if (m) return typeof out === 'string' ? out : out(m);
  }
  return localizeDates(text);
}

/** Mensaje para el cajero a partir de cualquier error (JSON de Nest, texto o Error). */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : typeof err === 'string' ? err.trim() : '';
  if (!raw) return fallback;
  let parts: string[] = [raw];
  try {
    const parsed = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) parts = parsed.message;
    else if (typeof parsed.message === 'string') parts = [parsed.message];
  } catch {
    /* texto plano */
  }
  const out = [...new Set(parts.map(translateOne).filter(Boolean))].join(' · ');
  // Un mensaje en inglés que no conocemos no se le enseña al cajero: mejor la frase del lugar.
  return (mensajeEnIngles(out) ? fallback : out).slice(0, 240) || fallback;
}

/** El precio cambió desde que se mostró el total: la venta no se hizo. */
export function isPriceChanged(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  try {
    return (JSON.parse(err.message) as { code?: string }).code === 'PRICE_CHANGED';
  } catch {
    return false;
  }
}
