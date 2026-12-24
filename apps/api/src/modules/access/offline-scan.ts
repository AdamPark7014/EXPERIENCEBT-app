import { ROTATION_SECONDS } from '@boletera/crypto';

/** Hasta cuánto después de leerse se acepta una lectura hecha sin conexión. */
export const OFFLINE_SCAN_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** El mismo adelanto de reloj que ya se tolera al leer un QR en vivo. */
export const OFFLINE_SCAN_CLOCK_MARGIN_MS = ROTATION_SECONDS * 1000;

export const LATER_MOVEMENT_ES =
  'Lectura sin conexión denegada: el boleto ya tiene un movimiento posterior registrado.';

/** Hora de lectura declarada por el escáner; nada si es futura, demasiado vieja o ilegible. */
export function offlineReadAt(value: string | undefined, nowMs = Date.now()): Date | undefined {
  if (!value) return undefined;
  const at = new Date(value);
  const age = nowMs - at.getTime();
  if (!(age >= -OFFLINE_SCAN_CLOCK_MARGIN_MS && age <= OFFLINE_SCAN_MAX_AGE_MS)) return undefined;
  return at;
}

/** Marca legible de una lectura aprobada; la hora exacta en UTC va en la auditoría. */
export function offlineScanNote(readAt: Date): string {
  const at = readAt.toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return `Sin conexión: leído ${at} (hora de México)`;
}
