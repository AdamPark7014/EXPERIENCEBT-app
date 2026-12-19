import { deriveTicketQrKey } from '@boletera/crypto';
import { requireJwtSecret } from '../auth/jwt-secret';

export function ticketQrSecret(): string {
  return process.env.TICKET_QR_SECRET || requireJwtSecret();
}

/** Llave del QR dinámico de un boleto; cambia cuando cambia su código (transferencia). */
export function ticketQrKey(ticket: { id: string; eventId: string; code: string }): string {
  return deriveTicketQrKey(ticket.id, ticket.eventId, ticket.code, ticketQrSecret());
}
