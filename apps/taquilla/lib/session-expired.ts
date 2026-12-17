/**
 * Sesión vencida (capataz r40): cuando el servidor responde 401 la taquilla lo dice en voz alta,
 * en vez de mostrar listas vacías como si no hubiera eventos.
 */
type Listener = (expired: boolean) => void;

let expired = false;
const listeners = new Set<Listener>();

export function markSessionExpired(value = true): void {
  if (expired === value) return;
  expired = value;
  if (typeof document !== 'undefined') {
    if (expired) document.documentElement.dataset.session = 'expired';
    else delete document.documentElement.dataset.session;
  }
  for (const l of listeners) l(expired);
}

export function isSessionExpired(): boolean {
  return expired;
}

export function subscribeSessionExpired(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function serverSessionExpired(): boolean {
  return false;
}
