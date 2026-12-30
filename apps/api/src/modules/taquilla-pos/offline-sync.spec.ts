import { CheckoutService } from './checkout.service';

function build(sale: unknown = null) {
  const service = Object.create(CheckoutService.prototype) as CheckoutService;
  const findSaleByClientId = jest.fn().mockResolvedValue(sale);
  Object.assign(service, {
    access: { requireTerminal: jest.fn().mockResolvedValue({ id: 'term1', organizationId: 'org1' }) },
    prisma: { posTerminal: { update: jest.fn() } },
    audit: { log: jest.fn() },
    tenant: { current: () => ({ userId: 'u1' }) },
    logger: { error: jest.fn() },
    idempotency: { findSaleByClientId },
  });
  return { service, findSaleByClientId };
}

describe('ventas hechas sin conexión', () => {
  it('dice cuáles entraron y por qué no entraron las demás', async () => {
    const { service } = build();
    jest
      .spyOn(service, 'quickCheckout')
      .mockResolvedValueOnce({ orderId: 'o1', publicId: 'p1' } as never)
      .mockRejectedValueOnce(new Error('Ya no quedan boletos'));
    const checkoutData = { eventId: 'e1', expectedTotal: 250 } as never;
    const result = await service.syncOfflineTransactions('term1', [
      { sessionId: 's1', clientSaleId: 'c1', checkoutData },
      { sessionId: 's1', clientSaleId: 'c2', checkoutData },
    ]);
    expect(result).toMatchObject({
      synced: 1,
      failed: 1,
      errors: ['Ya no quedan boletos'],
      orders: [{ clientSaleId: 'c1', orderId: 'o1', publicId: 'p1' }],
    });
    // Ya se cobró: un cambio de precio posterior no la rechaza.
    expect(jest.mocked(service.quickCheckout).mock.calls[0][2].expectedTotal).toBeUndefined();
  });

  it('busca la venta sin respuesta solo en el cliente de esa caja', async () => {
    const { service, findSaleByClientId } = build({ id: 'o1', publicId: 'p1', totalAmount: '500.00', status: 'COMPLETED' });
    await expect(service.saleStatus('term1', 'c1')).resolves.toEqual({
      sale: { orderId: 'o1', publicId: 'p1', total: 500, status: 'COMPLETED' },
    });
    expect(findSaleByClientId).toHaveBeenCalledWith('org1', 'c1');
    await expect(build().service.saleStatus('term1', 'c1')).resolves.toEqual({ sale: null });
  });
});
