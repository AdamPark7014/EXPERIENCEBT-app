import { TicketStatus, type Prisma } from '@prisma/client';
import { takeGaTicket } from './take-ga-ticket';

export type LiberateHoldRef = {
  eventId: string;
  seatId: string | null;
  offerId: string | null;
  quantity?: number;
};

export type LiberateTicketClient = Pick<Prisma.TransactionClient, 'ticket' | '$queryRaw'>;

/**
 * Restore HELD tickets after a hold expires or is released.
 * Reserved seating: free by seatId.
 * GA: free up to `quantity` seatless tickets for the offer (FIFO by updatedAt).
 */
export async function liberateHeldInventory(
  tx: LiberateTicketClient,
  hold: LiberateHoldRef,
): Promise<number> {
  if (hold.seatId) {
    const result = await tx.ticket.updateMany({
      where: {
        eventId: hold.eventId,
        seatId: hold.seatId,
        status: TicketStatus.HELD,
      },
      data: { status: TicketStatus.AVAILABLE },
    });
    return result.count;
  }

  if (!hold.offerId) return 0;

  const qty = Math.max(1, hold.quantity ?? 1);
  let freed = 0;
  // De uno en uno y saltando los que otra compra está tocando: cuando vencían muchos apartados a la vez
  // todos soltaban el mismo boleto y los demás se quedaban apartados para siempre, sin poder venderse.
  for (let i = 0; i < qty; i++) {
    const ticket = await takeGaTicket(tx, {
      eventId: hold.eventId,
      offerId: hold.offerId,
      status: TicketStatus.HELD,
    });
    if (!ticket) break;
    const result = await tx.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.HELD },
      data: { status: TicketStatus.AVAILABLE },
    });
    freed += result.count;
  }
  return freed;
}
