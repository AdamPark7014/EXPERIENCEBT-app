import { TicketStatus } from '@prisma/client';

export type ScanDirection = 'ENTRY' | 'EXIT';

export const ENTRY_DOUBLE_DENIED_ES =
  'Entrada denegada: el boleto ya está dentro. Registra salida (EXIT) antes de volver a entrar.';

export const EXIT_NOT_INSIDE_ES =
  'Salida denegada: el boleto no está dentro. No hay salida que registrar.';

export const ENTRY_INVALID_STATUS_ES =
  'Entrada denegada: el boleto no es válido para acceso.';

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
}): { reason: string; message: string } {
  if (isCurrentlyInside(ticket)) {
    return { reason: 'Already inside', message: ENTRY_DOUBLE_DENIED_ES };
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
