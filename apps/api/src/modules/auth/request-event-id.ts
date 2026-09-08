/**
 * Misma resolucion de `eventId` que usa `EventScopeGuard` (y ahora
 * `JwtStrategy` para aplicar `eventPermissions`). Un solo sitio: si se
 * anade un header o un alias, ambos caminos lo ven.
 *
 * Orden: params → query → header → body.
 * Claves params/query/body: `eventId` | `event_id`.
 * Header: `x-event-id` / `X-Event-Id` (case-insensitive; Express ya lowercasing).
 * La URL (params/query) gana sobre el header; el header gana sobre el body.
 */

const HEADER_KEYS = ['x-event-id', 'X-Event-Id'] as const;

export function pickEventId(source: Record<string, unknown> | undefined): string | null {
  if (!source) return null;
  for (const key of ['eventId', 'event_id']) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/** Lee `x-event-id` / `X-Event-Id` de un mapa de headers HTTP. */
export function pickEventIdFromHeaders(
  headers: Record<string, unknown> | undefined,
): string | null {
  if (!headers) return null;
  for (const key of HEADER_KEYS) {
    const value = headers[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    // Express puede exponer el mismo header como array
    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) {
      return value[0].trim();
    }
  }
  // Fallback case-insensitive por si el mapa no esta normalizado
  for (const [rawKey, value] of Object.entries(headers)) {
    if (rawKey.toLowerCase() !== 'x-event-id') continue;
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) {
      return value[0].trim();
    }
  }
  return null;
}

export function resolveRequestEventId(request: {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  body?: Record<string, unknown>;
}): string | null {
  return (
    pickEventId(request.params) ??
    pickEventId(request.query) ??
    pickEventIdFromHeaders(request.headers) ??
    pickEventId(request.body)
  );
}
