import { ForbiddenException } from '@nestjs/common';
import { TicketStatus, TransferStatus } from '@prisma/client';
import { TicketTransferService } from './ticket-transfer.service';

function service(prisma: Record<string, unknown>) {
  const audit = { log: jest.fn() };
  const notifications = { enqueueEmail: jest.fn() };
  const tenant = { current: () => ({ privileged: false }), assertOrganization: jest.fn() };
  return new TicketTransferService(prisma as never, audit as never, notifications as never, tenant as never);
}

const ticketRow = {
  id: 't1',
  status: TicketStatus.SOLD,
  event: { id: 'e1', title: 'Feria', organizationId: 'o1', transferAllowed: true, nonTransferable: false },
  orderItem: { order: { userId: 'atk', buyerEmail: 'victima@correo.mx', posOps: null } },
};

describe('TicketTransferService', () => {
  it('una cuenta sin verificar no transfiere la compra de invitado ligada a su correo', async () => {
    const svc = service({
      ticket: { findUnique: jest.fn().mockResolvedValue(ticketRow) },
      ticketTransfer: { findFirst: jest.fn().mockResolvedValue(null) },
      user: { findUnique: jest.fn().mockResolvedValue({ email: 'victima@correo.mx', emailVerified: false }) },
    });
    await expect(
      svc.initiate({ userId: 'atk', email: 'victima@correo.mx' }, { ticketId: 't1', toEmail: 'yo@atacante.mx' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('al aceptar, el boleto recibe un código nuevo', async () => {
    const ticketUpdate = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      ticketTransfer: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ticket: { updateMany: ticketUpdate },
    };
    const svc = service({
      ticketTransfer: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'tr1',
          ticketId: 't1',
          fromUserId: 'a',
          toEmail: 'b@correo.mx',
          status: TransferStatus.PENDING,
          expiresAt: new Date(Date.now() + 60_000),
          ticket: { id: 't1', status: TicketStatus.SOLD, event: { organizationId: 'o1' } },
        }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ email: 'b@correo.mx', firstName: 'B', lastName: 'C' }) },
      ticket: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 't1' }) },
      $transaction: (fn: (t: unknown) => unknown) => fn(tx),
    });
    await svc.accept('TRF-X', { userId: 'b', email: 'b@correo.mx' });
    const data = ticketUpdate.mock.calls[0][0].data;
    expect(data.code).toMatch(/^BLT-[0-9A-F]{16}$/);
  });
});
