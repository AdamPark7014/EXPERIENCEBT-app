'use client';

/**
 * Fila virtual: el turno y el pase viven en sessionStorage de la pestaña.
 * El pase viaja en `x-queue-pass` al apartar boletos; el servidor lo valida.
 */
export type StoredQueue = { ticket?: string; pass?: string; passExpiresAt?: string };

/** Respaldo sin almacenamiento (modo privado): sin él, cada consulta formaba de nuevo al comprador al final. */
const enMemoria = new Map<string, StoredQueue>();

const key = (eventId: string) => `ebt.queue.${eventId}`;

export function readQueue(eventId: string): StoredQueue {
  if (typeof window === 'undefined') return {};
  try {
    const guardado = window.sessionStorage.getItem(key(eventId));
    return guardado ? (JSON.parse(guardado) as StoredQueue) : (enMemoria.get(eventId) ?? {});
  } catch {
    return enMemoria.get(eventId) ?? {};
  }
}

export function writeQueue(eventId: string, value: StoredQueue) {
  enMemoria.set(eventId, value);
  try {
    window.sessionStorage.setItem(key(eventId), JSON.stringify(value));
  } catch {
    /* modo privado sin almacenamiento: el turno vive sólo en memoria */
  }
}

/**
 * Headers para POST /inventory/holds… El pase se manda siempre que exista: si ya venció lo dice el servidor. Con el
 * reloj del teléfono adelantado, aquí parecía vencido y el comprador no podía apartar en su turno.
 */
export function queueHeaders(eventId: string): Record<string, string> {
  const { pass } = readQueue(eventId);
  return pass ? { 'x-queue-pass': pass } : {};
}

const AVISO = 'ebt-fila';

/** El servidor rechazó el apartado por la fila (sin turno, vencido o ya usado): la sala de espera debe reaccionar. */
export function avisaFila(eventId: string, error: unknown): void {
  const code = (error as { body?: { code?: unknown } | null } | null)?.body?.code;
  if (typeof code === 'string' && code.startsWith('QUEUE_')) window.dispatchEvent(new CustomEvent(AVISO, { detail: { eventId, code } }));
}

export function alRechazarFila(eventId: string, fn: (code: string) => void): () => void {
  const oye = (e: Event) => {
    const d = (e as CustomEvent<{ eventId: string; code: string }>).detail;
    if (d.eventId === eventId) fn(d.code);
  };
  window.addEventListener(AVISO, oye);
  return () => window.removeEventListener(AVISO, oye);
}
