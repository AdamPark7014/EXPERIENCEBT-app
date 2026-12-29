import { BadRequestException } from '@nestjs/common';
import { EventStatus, OrderStatus, TicketStatus } from '@prisma/client';
import { OrdersService } from './orders.service';

const servicio = (status: OrderStatus) => {
  const order = {
    id: 'o',
    publicId: 'EBT-1',
    eventId: 'e',
    organizationId: 'org',
    status,
    event: { title: 'Feria', startsAt: new Date(), status: EventStatus.SCHEDULED },
    items: [{ tickets: [{ id: 't', code: 'c', status: TicketStatus.SOLD, section: 'General', row: null, seatNumber: null }] }],
    refunds: [{ amount: '100.10' }, { amount: '20.20' }],
  };
  const s = Object.create(OrdersService.prototype);
  s.prisma = {
    order: { findFirst: async () => order },
    paymentIntent: { findFirst: async () => null },
  };
  s.assertTenantIfPresent = () => undefined;
  return s as OrdersService;
};

describe('compra con reembolso parcial', () => {
  const antes = process.env.TICKET_QR_SECRET;
  beforeAll(() => {
    process.env.TICKET_QR_SECRET = 'llave-de-prueba-'.repeat(4);
  });
  afterAll(() => {
    if (antes === undefined) delete process.env.TICKET_QR_SECRET;
    else process.env.TICKET_QR_SECRET = antes;
  });

  it('sigue entregando sus pases; la reembolsada completa no', async () => {
    const pases = await servicio(OrderStatus.PARTIALLY_REFUNDED).getPassesForOrder('EBT-1');
    expect(pases.passes.map((p) => p.ticketId)).toEqual(['t']);
    await expect(servicio(OrderStatus.REFUNDED).getPassesForOrder('EBT-1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('dice cuánto se devolvió, sin enseñar los movimientos', async () => {
    const orden = await servicio(OrderStatus.PARTIALLY_REFUNDED).getByPublicId('EBT-1');
    expect(orden.refundedAmount).toBe(120.3);
    expect(orden).not.toHaveProperty('refunds');
  });
});
