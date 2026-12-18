/**
 * Acceso del comprador invitado a su orden.
 *
 * Al crear la orden la API devuelve `capabilityToken`; sin él, `/orders/:publicId`, sus QR y su PDF dan 401
 * a quien no inició sesión. Lo guardamos en el navegador (sobrevive a la ida y vuelta por la pasarela) y lo
 * mandamos como `?token=` en cada lectura de la orden.
 */
const KEY_PREFIX = 'ebt-order-token:';
const TOKEN_RE = /^[A-Za-z0-9._~-]{8,512}$/;

export function isOrderToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_RE.test(value);
}

export function rememberOrderToken(publicId: string, token: string | null | undefined): void {
  if (!publicId || !isOrderToken(token)) return;
  try {
    window.localStorage.setItem(KEY_PREFIX + publicId, token);
  } catch {
    // Navegación privada o almacenamiento lleno: el enlace con ?token= sigue funcionando.
  }
}

export function storedOrderToken(publicId: string): string | null {
  if (!publicId) return null;
  try {
    const value = window.localStorage.getItem(KEY_PREFIX + publicId);
    return isOrderToken(value) ? value : null;
  } catch {
    return null;
  }
}

/** Agrega `token` a una ruta (respeta la query que ya tenga). Sin token válido la deja igual. */
export function withOrderToken(path: string, token: string | null | undefined): string {
  if (!isOrderToken(token)) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}token=${encodeURIComponent(token)}`;
}

/**
 * Llave vigente en el navegador: la del enlace (`?token=`, p. ej. el del correo) y, si no hay, la guardada al
 * comprar. Si viene en el enlace también se guarda, para que las pantallas siguientes la tengan.
 * Solo en el cliente (en el servidor devuelve null).
 */
export function currentOrderToken(publicId: string): string | null {
  if (typeof window === 'undefined' || !publicId) return null;
  let fromUrl: string | null = null;
  try {
    fromUrl = new URLSearchParams(window.location.search).get('token');
  } catch {
    fromUrl = null;
  }
  if (isOrderToken(fromUrl)) {
    rememberOrderToken(publicId, fromUrl);
    return fromUrl;
  }
  return storedOrderToken(publicId);
}

/** Ruta de la orden (o de una de sus lecturas) con la llave vigente del navegador. */
export function orderPathWithToken(publicId: string, path: string): string {
  return withOrderToken(path, currentOrderToken(publicId));
}
