import { ConflictException } from '@nestjs/common';
import { CheckoutService } from './checkout.service';

type Resolve = (
  sessionId: string,
  cashierId: string,
  data: { eventId: string; offerId: string; items: Array<{ offerId: string; quantity: number }> },
  eventId: string,
) => Promise<{ holdIds: string[] }>;

function build(createHold: jest.Mock) {
  const service = Object.assign(Object.create(CheckoutService.prototype), {
    inventory: { createHold },
  }) as CheckoutService;
  const release = jest.spyOn(service, 'releaseHolds').mockResolvedValue(undefined as never);
  const resolve = (service as unknown as { resolveHolds: Resolve }).resolveHolds.bind(service);
  return { release, resolve };
}

const CARRITO = {
  eventId: 'e',
  offerId: 'general',
  items: [
    { offerId: 'general', quantity: 2 },
    { offerId: 'ninos', quantity: 3 },
  ],
};

describe('varios tipos de boleto en una sola compra de taquilla', () => {
  it('aparta cada tipo con su cantidad', async () => {
    const createHold = jest.fn(async ({ offerId }: { offerId: string }) => ({
      holds: [{ id: `h-${offerId}` }],
      expiresAt: new Date(),
    }));
    const { resolve } = build(createHold);
    await expect(resolve('s', 'c', CARRITO, 'e')).resolves.toMatchObject({ holdIds: ['h-general', 'h-ninos'] });
    expect(createHold.mock.calls.map(([hold]) => hold)).toMatchObject(CARRITO.items);
  });

  it('si un tipo se agotó, suelta lo ya apartado y no cobra', async () => {
    const createHold = jest
      .fn()
      .mockResolvedValueOnce({ holds: [{ id: 'h-general' }], expiresAt: new Date() })
      .mockRejectedValueOnce(new ConflictException('agotado'));
    const { release, resolve } = build(createHold);
    await expect(resolve('s', 'c', CARRITO, 'e')).rejects.toThrow('agotado');
    expect(release).toHaveBeenCalledWith(['h-general']);
  });
});
