'use client';

/**
 * Fila virtual: el turno y el pase viven en sessionStorage de la pestaña.
 * El pase viaja en `x-queue-pass` al apartar boletos; el servidor lo valida.
 */
export type StoredQueue = { ticket?: string; pass?: string; passExpiresAt?: string };

const key = (eventId: string) => `ebt.queue.${eventId}`;

export function readQueue(eventId: string): StoredQueue {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.sessionStorage.getItem(key(eventId)) || '{}') as StoredQueue;
  } catch {
    return {};
  }
}

export function writeQueue(eventId: string, value: StoredQueue) {
  try {
    window.sessionStorage.setItem(key(eventId), JSON.stringify(value));
  } catch {
    /* modo privado sin almacenamiento: el turno vive sólo en memoria */
  }
}

export function validPass(eventId: string): string | null {
  const q = readQueue(eventId);
  if (!q.pass || !q.passExpiresAt) return null;
  return Date.parse(q.passExpiresAt) > Date.now() + 5_000 ? q.pass : null;
}

/** Headers para POST /inventory/holds… */
export function queueHeaders(eventId: string): Record<string, string> {
  const pass = validPass(eventId);
  return pass ? { 'x-queue-pass': pass } : {};
}
