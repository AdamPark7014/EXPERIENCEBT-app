'use client';

/**
 * Fila virtual: el turno y el pase se guardan en el teléfono, no en la pestaña: si el navegador la cierra (pasa al
 * abrir otra app o desde Instagram), al volver se conserva el lugar.
 * El pase viaja en `x-queue-pass` al apartar boletos; el servidor lo valida.
 */
export type StoredQueue = { ticket?: string; pass?: string; passExpiresAt?: string; desde?: number };

/** Un turno de otro día ya no dice nada: la cuenta de la fila pudo volver a empezar. */
const VIGENTE_MS = 6 * 60 * 60_000;

/** Respaldo sin almacenamiento (modo privado): sin él, cada consulta formaba de nuevo al comprador al final. */
const enMemoria = new Map<string, StoredQueue>();

const key = (eventId: string) => `ebt.queue.${eventId}`;

export function readQueue(eventId: string): StoredQueue {
  if (typeof window === 'undefined') return {};
  try {
    const guardado = window.localStorage.getItem(key(eventId));
    if (!guardado) return enMemoria.get(eventId) ?? {};
    const fila = JSON.parse(guardado) as StoredQueue;
    return Date.now() - (fila.desde ?? 0) < VIGENTE_MS ? fila : {};
  } catch {
    return enMemoria.get(eventId) ?? {};
  }
}

export function writeQueue(eventId: string, value: StoredQueue) {
  enMemoria.set(eventId, value);
  try {
    if (value.ticket) window.localStorage.setItem(key(eventId), JSON.stringify({ ...value, desde: Date.now() }));
    else window.localStorage.removeItem(key(eventId));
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

/** Cada cuánto preguntar por el lugar: seguido cuando falta poco, despacio si falta mucho. */
export function esperaEnFila(etaSeconds: number, azar: number): number {
  return Math.min(30, Math.max(4, etaSeconds / 10)) * 1000 * (1 + azar * 0.3);
}

/** Tras un fallo de red se vuelve a preguntar pronto y luego más espaciado, sin rendirse nunca. */
export function esperaTrasFallo(fallos: number, azar: number): number {
  return Math.min(20, 2 * 2 ** Math.min(fallos, 4)) * 1000 * (1 + azar * 0.5);
}

/**
 * Se forma en cuanto abre la venta, sin esperar a que cargue la página: con miles entrando a la vez, el lugar era de
 * quien le cargaba primero. Devuelve los segundos que faltan, o 0 si ya puede pasar o no se pudo formar.
 */
export async function formaAlAbrir(eventId: string, base: string): Promise<number> {
  if (readQueue(eventId).ticket) return 0;
  try {
    const res = await fetch(`${base}/queue/${encodeURIComponent(eventId)}/join`, {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return 0;
    const s = (await res.json()) as { state?: string; ticket?: string; pass?: string; passExpiresAt?: string; etaSeconds?: number };
    if (s.ticket) writeQueue(eventId, { ticket: s.ticket, pass: s.pass, passExpiresAt: s.passExpiresAt });
    return s.state === 'waiting' ? (s.etaSeconds ?? 0) : 0;
  } catch {
    return 0;
  }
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
