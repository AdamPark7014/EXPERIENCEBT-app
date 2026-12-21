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

  it('quien recibe obtiene el pase con la llave del código nuevo; el que ya volvió a transferir no', async () => {
    process.env.TICKET_QR_SECRET = 'prueba-de-llave-de-qr-0123456789abcdef';
    const event = { id: 'e1', title: 'Feria', slug: 'feria', startsAt: new Date(), endsAt: null, venue: null, organization: { slug: 'puebla', tenantTheme: { subdomain: 'feriapuebla' } } };
    const fila = (id: string, toUserId: string) => ({
      id, code: `BLT-${id}`, status: TicketStatus.SOLD, section: null, row: null, seatNumber: null, event,
      transfers: [{ id: `tr-${id}`, toUserId, acceptedAt: new Date() }],
    });
    const svc = service({ ticket: { findMany: jest.fn().mockResolvedValue([fila('t1', 'b'), fila('t2', 'otro')]) } });
    const res = await svc.receivedPasses('b');
    expect(res.tickets.map((t) => t.pass.ticketId)).toEqual(['t1']);
    expect(res.tickets[0].pass.key).toBeTruthy();
    expect(res.tickets[0].host).toMatch(/^feriapuebla\./);
    expect(JSON.stringify(res)).not.toContain('BLT-t1');
  });

  it.each([
    [true, { OR: [{ toEmail: 'b@correo.mx' }, { toUserId: 'b' }] }],
    [false, { toUserId: 'b' }],
  ])('con correo comprobado=%s, las recibidas se buscan sin regalar códigos ajenos', async (emailVerified, where) => {
    const findMany = jest.fn().mockResolvedValue([]);
    const svc = service({
      ticketTransfer: { findMany },
      user: { findUnique: jest.fn().mockResolvedValue({ email: 'b@correo.mx', emailVerified }) },
    });
    await svc.listByUser({ userId: 'b', email: 'b@correo.mx' }, {});
    expect(findMany.mock.calls[1][0].where).toEqual(where);
    expect(findMany.mock.calls[0][0].select.ticket.select.code).toBeUndefined();
  });
});
