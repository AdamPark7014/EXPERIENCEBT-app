import type { Request } from 'express';

/**
 * Distingue un cliente nativo (Android / iOS) de un navegador.
 *
 * Importa porque el modelo de sesion del navegador y el del movil son
 * incompatibles en un punto concreto: el refresh token viaja en una cookie
 * `HttpOnly` con `SameSite=strict` y su POST exige CSRF. Eso protege al
 * navegador —que adjunta la cookie solo por estar en el dominio— pero deja al
 * movil sin forma limpia de renovar, porque el body del login nunca expone el
 * refresh. Con un access token de 15 minutos, la app quedaria desconectada cada
 * cuarto de hora.
 *
 * La cabecera la pone el cliente, asi que NO es una credencial ni concede nada:
 * solo elige el formato de la respuesta. La seguridad sigue estando en el token.
 */
export const CLIENT_PLATFORM_HEADER = 'x-client-platform';

const NATIVE_PLATFORMS = new Set(['android', 'ios']);

export function clientPlatform(request: Request): string | null {
  const raw = request.headers[CLIENT_PLATFORM_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && normalized.length <= 32 ? normalized : null;
}

export function isNativeClient(request: Request): boolean {
  const platform = clientPlatform(request);
  return platform !== null && NATIVE_PLATFORMS.has(platform);
}
