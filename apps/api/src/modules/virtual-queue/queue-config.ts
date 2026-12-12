/**
 * Fila virtual por evento: `Event.metadata.queue`.
 *
 *   { enabled: true, admitPerMinute: 300, passMinutes: 10 }
 *
 * - admitPerMinute: cuántas personas pasan de la sala de espera a comprar por minuto.
 * - passMinutes: cuánto dura el pase para apartar boletos una vez que te toca.
 */
export type QueueConfig = {
  enabled: boolean;
  admitPerMinute: number;
  passMinutes: number;
};

export const QUEUE_DEFAULTS: QueueConfig = { enabled: false, admitPerMinute: 300, passMinutes: 10 };

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = typeof n === 'number' ? n : typeof n === 'string' ? Number(n) : NaN;
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v)));
}

export function parseQueueConfig(metadata: unknown): QueueConfig {
  const raw =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>).queue
      : undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...QUEUE_DEFAULTS };
  const q = raw as Record<string, unknown>;
  return {
    enabled: q.enabled === true,
    admitPerMinute: clamp(q.admitPerMinute, 1, 100_000, QUEUE_DEFAULTS.admitPerMinute),
    passMinutes: clamp(q.passMinutes, 2, 60, QUEUE_DEFAULTS.passMinutes),
  };
}

/** Segundos estimados para que pasen `ahead` personas al ritmo configurado. */
export function etaSeconds(ahead: number, admitPerMinute: number): number {
  if (ahead <= 0) return 0;
  return Math.ceil((ahead / Math.max(1, admitPerMinute)) * 60);
}
