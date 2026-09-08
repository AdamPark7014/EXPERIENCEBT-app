/**
 * Misma resolucion de `eventId` que usa `EventScopeGuard` (y ahora
 * `JwtStrategy` para aplicar `eventPermissions`). Un solo sitio: si se
 * anade un header o un alias, ambos caminos lo ven.
 *
 * Orden: params → query → body. Claves: `eventId` | `event_id`.
 */
export function pickEventId(source: Record<string, unknown> | undefined): string | null {
  if (!source) return null;
  for (const key of ['eventId', 'event_id']) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

export function resolveRequestEventId(request: {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}): string | null {
  return pickEventId(request.params) ?? pickEventId(request.query) ?? pickEventId(request.body);
}
