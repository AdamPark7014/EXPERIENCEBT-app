import { randomBytes } from 'crypto';
import type { PrismaClient } from '@prisma/client';

/**
 * On first successful ENTRY: revoke inbox/PDF delivery for this ticket forever
 * (EXIT / re-entry must NOT clear these flags — physical presence is the gate).
 *
 * Sibling access-entry-exit-rules: call from admitTicket after a successful
 * ENTRY update (currentlyInside / SOLD→USED). EXIT must never clear these flags.
 */
export async function markEmailDeliveryBlockedAfterEntry(
  prisma: Pick<PrismaClient, 'ticket' | 'order'>,
  ticketId: string,
): Promise<void> {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId },
    select: {
      id: true,
      emailDeliveryBlocked: true,
      orderItem: { select: { orderId: true } },
    },
  });
  if (!ticket) return;

  if (!ticket.emailDeliveryBlocked) {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { emailDeliveryBlocked: true },
    });
  }

  const orderId = ticket.orderItem?.orderId;
  if (!orderId) return;

  const order = await prisma.order.findFirst({
    where: { id: orderId },
    select: { id: true, emailDeliveryBlocked: true },
  });
  if (!order) return;

  // Always rotate token on ENTRY so any prior email link is dead; flag is sticky.
  const nextToken = randomBytes(24).toString('base64url');
  await prisma.order.update({
    where: { id: order.id },
    data: {
      emailDeliveryBlocked: true,
      ...(order.emailDeliveryBlocked
        ? {}
        : { emailDeliveryBlockedAt: new Date() }),
      ticketsEmailToken: nextToken,
    },
  });
}

export const EMAIL_DELIVERY_BLOCKED_MESSAGE =
  'Correo y descarga de boletos inhabilitados: el titular ya ingresó. La presencia física es el control de acceso.';
