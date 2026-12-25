import type { AuditEntry } from '@/lib/queries/audit';
import { isSensitive } from './labels';

export type AuditWarning = { id: string; urgent: boolean; title: string; advice: string };

const WINDOW_MS = 15 * 60 * 1000;

const time = (entry: AuditEntry) => new Date(entry.createdAt).getTime();

/** El tramo de 15 minutos con más registros. */
function busiest(entries: readonly AuditEntry[]): AuditEntry[] {
  const sorted = [...entries].sort((a, b) => time(a) - time(b));
  let best: AuditEntry[] = [];
  let start = 0;
  for (let end = 0; end < sorted.length; end += 1) {
    while (time(sorted[end]!) - time(sorted[start]!) > WINDOW_MS) start += 1;
    if (end - start + 1 > best.length) best = sorted.slice(start, end + 1);
  }
  return best;
}

/** Lo que merece que alguien lo mire, con qué hacer al respecto. */
export function findWarnings(entries: readonly AuditEntry[]): AuditWarning[] {
  const warnings: AuditWarning[] = [];

  const failed = busiest(entries.filter((e) => e.action === 'AUTH_LOGIN_FAILED'));
  if (failed.length >= 5) {
    warnings.push({
      id: 'failed-logins',
      urgent: true,
      title: `${failed.length} intentos de entrada fallidos en 15 minutos`,
      advice: 'Puede ser alguien adivinando una contraseña. Pide a tu equipo que cambie la suya.',
    });
  }

  if (entries.some((e) => e.action === 'AUTH_REFRESH_REUSE_DETECTED')) {
    warnings.push({
      id: 'copied-session',
      urgent: true,
      title: 'Se intentó usar una sesión copiada',
      advice: 'Ya la cerramos. Esa persona debe cambiar su contraseña.',
    });
  }

  const pins = busiest(entries.filter((e) => e.action === 'pos.manager_pin.failed'));
  if (pins.length >= 3) {
    warnings.push({
      id: 'failed-pins',
      urgent: false,
      title: `${pins.length} PIN de encargado incorrectos en 15 minutos`,
      advice: 'Pregunta en esa taquilla quién lo intentó.',
    });
  }

  const night = entries.filter((e) => {
    const hour = new Date(e.createdAt).getHours();
    return isSensitive(e) && hour < 5;
  });
  if (night.length >= 3) {
    warnings.push({
      id: 'night',
      urgent: false,
      title: `${night.length} cambios importantes entre las 12 y las 5 de la mañana`,
      advice: 'Confirma que alguien de tu equipo estaba trabajando a esa hora.',
    });
  }

  return warnings;
}
