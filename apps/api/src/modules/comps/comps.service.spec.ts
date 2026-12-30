import { CompsService } from './comps.service';

function build(remaining = 10) {
  const paid = new Map<string, string>();
  const createOrder = jest.fn(async ({ idempotencyKey }: { idempotencyKey: string }) => {
    const publicId = `p${paid.size + 1}`;
    paid.set(idempotencyKey, publicId);
    return { publicId };
  });
  const prisma = {
    event: { findFirst: async () => ({ id: 'e1', organizationId: 'org1', title: 'Feria' }) },
    offer: { findFirst: async () => ({ id: 'z1', name: 'General', remainingQuantity: remaining }) },
    paymentIntent: {
      findMany: async ({ where }: { where: { idempotencyKey: { in: string[] } } }) =>
        where.idempotencyKey.in.filter((k) => paid.has(k)).map((k) => ({ idempotencyKey: k, orderId: paid.get(k) })),
    },
    order: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id, publicId: id })),
    },
  };
  const inventory = { createBestAvailableHold: jest.fn(async () => ({ holds: [{ id: 'h1' }] })) };
  const tenant = { current: () => ({ organizationId: 'org1' }), assertOrganization: () => undefined };
  const audit = { log: jest.fn() };
  const service = new CompsService(prisma as never, inventory as never, { createOrder } as never, tenant as never, audit as never);
  return { service, createOrder, inventory };
}

describe('cortesías por lista', () => {
  const list = 'ana@x.mx, 2\nluis@x.mx';

  it('repetir el envío con el mismo folio solo termina lo que faltó', async () => {
    const { service, createOrder, inventory } = build(3);
    createOrder.mockImplementationOnce(createOrder.getMockImplementation()!).mockRejectedValueOnce(new Error('se cayó'));
    const dto = { offerId: 'z1', list, batchId: 'folio-0001' };
    await expect(service.send('e1', dto)).resolves.toMatchObject({ sent: 1, failed: 1 });
    await expect(service.send('e1', dto)).resolves.toMatchObject({ sent: 2, failed: 0, tickets: 3 });
    expect(createOrder).toHaveBeenCalledTimes(3);
    expect(inventory.createBestAvailableHold).toHaveBeenCalledTimes(3);
  });

  it('dos envíos distintos sí mandan dos veces', async () => {
    const { service, createOrder } = build();
    await service.send('e1', { offerId: 'z1', list, batchId: 'folio-0001' });
    await service.send('e1', { offerId: 'z1', list, batchId: 'folio-0002' });
    expect(createOrder).toHaveBeenCalledTimes(4);
  });
});
