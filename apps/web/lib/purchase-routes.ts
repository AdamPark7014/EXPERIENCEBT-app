/**
 * Rutas de recuperación del embudo Pumpkin (evento único).
 * Nunca mandar al usuario a `/events` (alias de home / marketplace).
 */
export const TICKETS_HREF = '/boletos';

/** Boletos de ESTE evento: en una tienda con varios, «Cambiar boletos» no lleva al evento principal. */
export function eventTicketsHref(slug?: string | null): string {
  return slug ? `${TICKETS_HREF}?evento=${encodeURIComponent(slug)}` : TICKETS_HREF;
}
