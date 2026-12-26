import type { Prisma, TicketStatus } from '@prisma/client';

/**
 * Un boleto sin asiento para esta compra, dejándolo apartado para esta transacción.
 *
 * Los que otra compra está tomando en ese instante se saltan (SKIP LOCKED). Con un `findFirst` normal dos
 * pagos simultáneos elegían el mismo boleto y al segundo, ya cobrado, le fallaba la confirmación.
 */
export async function takeGaTicket(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  where: { eventId: string; offerId: string; status: TicketStatus },
): Promise<{ id: string } | null> {
  const [ticket] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Ticket"
    WHERE "eventId" = ${where.eventId}
      AND "offerId" = ${where.offerId}
      AND "status" = ${where.status}::"TicketStatus"
      AND "seatId" IS NULL
    ORDER BY "updatedAt" ASC, "id" ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED`;
  return ticket ?? null;
}
