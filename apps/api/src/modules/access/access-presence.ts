import { TicketStatus } from '@prisma/client';

export type ScanDirection = 'ENTRY' | 'EXIT';

export const ENTRY_DOUBLE_DENIED_ES =
  'Entrada denegada: el boleto ya está dentro. Registra su salida antes de dejarlo entrar otra vez.';

/** Sin reingreso no sirve pedir que marquen la salida: después tampoco entraría. */
export const ENTRY_USED_NO_REENTRY_ES =
  'Entrada denegada: el boleto ya está dentro y este evento no permite reingreso.';

export const EXIT_NOT_INSIDE_ES =
  'Salida denegada: el boleto no está dentro. No hay salida que registrar.';

export const ENTRY_INVALID_STATUS_ES =
  'Entrada denegada: el boleto no es válido para acceso.';

export const ENTRY_REFUND_PENDING_ES =
  'Entrada denegada: esta compra tiene un reembolso en trámite. Si fue un error, se retira la solicitud en el panel.';

export const EXIT_INVALID_STATUS_ES =
  'Salida denegada: el boleto no es válido para salida.';

/** True when the holder is currently inside the venue (flag, or legacy USED). */
export function isCurrentlyInside(ticket: {
  currentlyInside: boolean;
  status: TicketStatus;
}): boolean {
  return ticket.currentlyInside || ticket.status === TicketStatus.USED;
}

/** ENTRY only when outside and ticket is still admit-eligible (SOLD). */
export function canAdmitEntry(ticket: {
  currentlyInside: boolean;
  status: TicketStatus;
}): boolean {
  return !isCurrentlyInside(ticket) && ticket.status === TicketStatus.SOLD;
}

/** EXIT only when last successful presence is inside (USED / currentlyInside). */
export function canAdmitExit(ticket: {
  currentlyInside: boolean;
  status: TicketStatus;
}): boolean {
  return isCurrentlyInside(ticket) && ticket.status === TicketStatus.USED;
}

export function entryDenialFor(ticket: {
  currentlyInside: boolean;
  status: TicketStatus;
}, reentry = true): { reason: string; message: string } {
  if (isCurrentlyInside(ticket)) {
    return { reason: 'Already inside', message: reentry ? ENTRY_DOUBLE_DENIED_ES : ENTRY_USED_NO_REENTRY_ES };
  }
  return {
    reason: `Invalid status: ${ticket.status}`,
    message: ENTRY_INVALID_STATUS_ES,
  };
}

export function exitDenialFor(ticket: {
  currentlyInside: boolean;
  status: TicketStatus;
}): { reason: string; message: string } {
  if (!isCurrentlyInside(ticket) && ticket.status === TicketStatus.SOLD) {
    return { reason: 'Not inside', message: EXIT_NOT_INSIDE_ES };
  }
  return {
    reason: `Invalid status: ${ticket.status}`,
    message: EXIT_INVALID_STATUS_ES,
  };
}

export const REENTRY_DISABLED_ES =
  'Entrada denegada: este evento no permite reingreso y el boleto ya salió.';

/**
 * Reingreso por evento en `Event.metadata.access.allowReentry` (por omisión sí).
 * La feria lo apaga: entra una vez, sale una vez (minuta 11-12-2026).
 */
export function reentryAllowed(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return true;
  const access = (metadata as { access?: unknown }).access;
  if (!access || typeof access !== 'object' || Array.isArray(access)) return true;
  return (access as { allowReentry?: unknown }).allowReentry !== false;
}

/** Cuánto antes de abrir puertas ya se deja entrar: montaje, prensa y pruebas del mismo día. */
const EARLY_ENTRY_MS = 24 * 60 * 60 * 1000;

type GateSchedule = { startsAt?: Date | null; doorsAt?: Date | null };

/** Apertura de puertas; si la hora capturada es posterior al inicio, vale el inicio. */
function doorsOpenAt(event: GateSchedule): Date | null {
  if (!event.startsAt) return null;
  return event.doorsAt && event.doorsAt < event.startsAt ? event.doorsAt : event.startsAt;
}

/** Desde cuándo una lectura marca la entrada, o `null` si el evento no tiene fecha. */
export function entryOpensAt(event: GateSchedule): Date | null {
  const doors = doorsOpenAt(event);
  return doors && new Date(doors.getTime() - EARLY_ENTRY_MS);
}

export function tooEarlyMessage(event: GateSchedule): string {
  const day = doorsOpenAt(event)!.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Mexico_City',
  });
  return `El boleto es válido, pero las puertas abren el ${day}. No se marcó su entrada.`;
}
