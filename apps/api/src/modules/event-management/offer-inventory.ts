import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, TicketStatus } from '@prisma/client';
import { generateTicketCode } from '@boletera/crypto';
import { LaunchError, missingTickets, planQuantityChange } from '../platform/launch';

const MINT_CHUNK = 2000;

/**
 * Emite lo que falta de un tipo de boleto; sin boletos emitidos no hay nada que apartar y la venta contesta «agotado».
 * El candado de fila evita duplicar si dos personas (o el programador) llegan a la vez.
 */
export async function mintMissingTickets(tx: Prisma.TransactionClient, offerId: string): Promise<number> {
  await tx.$queryRaw`SELECT id FROM "Offer" WHERE id = ${offerId} FOR UPDATE`;
  const offer = await tx.offer.findUnique({
    where: { id: offerId },
    select: { eventId: true, name: true, basePrice: true, totalQuantity: true },
  });
  if (!offer) return 0;
  const minted = await tx.ticket.count({ where: { offerId } });
  const missing = missingTickets({ quantity: offer.totalQuantity, minted }, false);
  for (let i = 0; i < missing; i += MINT_CHUNK) {
    await tx.ticket.createMany({
      data: Array.from({ length: Math.min(MINT_CHUNK, missing - i) }, () => ({
        code: generateTicketCode(),
        eventId: offer.eventId,
        offerId,
        status: TicketStatus.AVAILABLE,
        section: offer.name,
        originalPrice: offer.basePrice,
      })),
    });
  }
  return missing;
}

/**
 * Cambia cuántos boletos hay de un tipo. Nunca baja de lo vendido o apartado; si ya había de más emitidos, retira los
 * que nadie tiene. Con mapa de asientos no aplica: ahí el cupo son las butacas.
 */
export async function changeOfferQuantity(
  tx: Prisma.TransactionClient,
  offerId: string,
  quantity: number,
): Promise<{ eventId: string; before: number }> {
  await tx.$queryRaw`SELECT id FROM "Offer" WHERE id = ${offerId} FOR UPDATE`;
  const offer = await tx.offer.findUnique({
    where: { id: offerId },
    select: { eventId: true, totalQuantity: true, soldQuantity: true },
  });
  if (!offer) throw new NotFoundException('Boleto no encontrado');
  const [minted, free, seated] = await Promise.all([
    tx.ticket.count({ where: { offerId } }),
    tx.ticket.count({ where: { offerId, status: TicketStatus.AVAILABLE, seatId: null } }),
    tx.ticket.count({ where: { offerId, seatId: { not: null } } }),
  ]);
  if (seated > 0) {
    throw new BadRequestException('Este boleto sale de un mapa con asientos: el cupo se cambia en el mapa.');
  }
  let next: ReturnType<typeof planQuantityChange>;
  try {
    next = planQuantityChange(offer, minted - free, quantity);
  } catch (err) {
    if (err instanceof LaunchError) throw new BadRequestException(err.message);
    throw err;
  }
  const excess = minted - quantity;
  if (excess > 0) {
    const victims = await tx.ticket.findMany({
      where: { offerId, status: TicketStatus.AVAILABLE, seatId: null },
      select: { id: true },
      orderBy: { createdAt: 'desc' },
      take: excess,
    });
    await tx.ticket.deleteMany({ where: { id: { in: victims.map((v) => v.id) }, status: TicketStatus.AVAILABLE } });
  }
  await tx.offer.update({ where: { id: offerId }, data: next });
  await syncEventCapacity(tx, offer.eventId);
  return { eventId: offer.eventId, before: offer.totalQuantity };
}

export async function syncEventCapacity(tx: Prisma.TransactionClient, eventId: string): Promise<void> {
  const totals = await tx.offer.aggregate({ where: { eventId }, _sum: { totalQuantity: true } });
  await tx.event.update({ where: { id: eventId }, data: { totalCapacity: totals._sum.totalQuantity ?? 0 } });
}

/** Tipos de boleto que alguien pausó a mano: abrir la venta no debe volver a prenderlos. */
export function pausedOfferIds(metadata: unknown): string[] {
  const list = (metadata as { pausedOffers?: unknown } | null)?.pausedOffers;
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
}

/** Copia de un evento con mapa: sus zonas son butacas y se emiten al publicar el mapa, no por cantidad. */
export function waitsForSeatMap(metadata: unknown): boolean {
  return (metadata as { needsSeatMap?: unknown } | null)?.needsSeatMap === true;
}
