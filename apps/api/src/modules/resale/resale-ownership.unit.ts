import { ForbiddenException } from '@nestjs/common';
import { ResaleService } from './resale.service';

const ticket = {
  id: 't1',
  status: 'SOLD',
  orderItemId: 'oi',
  buyerEmail: 'victima@x.mx',
  createdAt: new Date(),
  eventId: 'e1',
  offer: { basePrice: 100 },
  event: { allowResale: true, nonTransferable: false, organizationId: 'org' },
  orderItem: { order: { userId: 'victima', buyerEmail: 'victima@x.mx', posOps: null } },
};

function build(account: { id: string; email: string; emailVerified: boolean }, transferTo?: string) {
  const prisma: any = {
    ticket: { findUnique: jest.fn().mockResolvedValue(ticket) },
    ticketTransfer: { findFirst: jest.fn().mockResolvedValue(transferTo ? { toUserId: transferTo } : null) },
    user: { findUnique: jest.fn().mockResolvedValue(account) },
  };
  const tenant: any = { current: () => ({ privileged: false }), assertOrganization: jest.fn() };
  const redis: any = { get: jest.fn(), setHold: jest.fn() };
  return new ResaleService(prisma, tenant, { log: jest.fn() } as any, redis);
}

describe('Reventa: solo el dueño anuncia', () => {
  it('una cuenta con el correo de otro sin verificar no anuncia su boleto', async () => {
    const svc = build({ id: 'intruso', email: 'victima@x.mx', emailVerified: false });
    await expect(
      svc.createListing({ ticketId: 't1', askingPrice: 100, sellerId: 'intruso', sellerEmail: 'victima@x.mx' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('quien ya transfirió el boleto no lo puede anunciar', async () => {
    const svc = build({ id: 'victima', email: 'victima@x.mx', emailVerified: true }, 'nuevo');
    await expect(
      svc.createListing({ ticketId: 't1', askingPrice: 100, sellerId: 'victima', sellerEmail: 'victima@x.mx' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
