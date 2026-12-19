import { PricingService } from './pricing.service';

describe('cupo de un código promocional', () => {
  const svc = (pending: number) =>
    new (PricingService as any)({ order: { count: jest.fn().mockResolvedValue(pending) } });

  it('las compras pendientes vigentes cuentan contra el límite', async () => {
    const promo = { id: 'p1', usageLimit: 10, usageCount: 8 };
    await expect(svc(1)['promotionHasRoom'](promo)).resolves.toBe(true);
    await expect(svc(2)['promotionHasRoom'](promo)).resolves.toBe(false);
  });

  it('sin límite siempre hay cupo', async () => {
    await expect(svc(999)['promotionHasRoom']({ id: 'p', usageLimit: null, usageCount: 5 })).resolves.toBe(true);
  });
});
