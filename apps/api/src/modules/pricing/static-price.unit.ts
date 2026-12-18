import { PricingService } from './pricing.service';

// Con el precio dinámico apagado se cobra el precio de la zona, sin importar cuántos días falten.
function serviceFor(enableDynamic: boolean, daysAhead: number, maxPrice = 100000) {
  const prisma = {
    event: {
      findUnique: async () => ({
        id: 'ev',
        organizationId: 'org',
        startsAt: new Date(Date.now() + daysAhead * 86_400_000),
        enableDynamic,
        minPrice: 0,
        maxPrice,
        surgeThreshold: null,
        surgePriceMultiplier: null,
        metadata: {},
      }),
    },
    offer: {
      findUnique: async () => ({
        id: 'vip',
        eventId: 'ev',
        zone: 'VIP',
        basePrice: 1800,
        totalQuantity: 100,
        soldQuantity: 0,
        remainingQuantity: 100,
      }),
    },
  };
  return new PricingService(prisma as never, {} as never);
}

describe('precio sin dinámico', () => {
  it.each([200, 45, 2, 0.5])('cobra el precio de la zona a %s días', async (days) => {
    const r = await serviceFor(false, days).calculatePrice({ eventId: 'ev', offerId: 'vip', quantity: 2 } as never);
    expect(Number(r.adjustedPrice)).toBe(1800);
    expect(r.dynamicMultiplier).toBe(1);
  });

  it('con dinámico encendido sí ajusta por fecha', async () => {
    const r = await serviceFor(true, 200).calculatePrice({ eventId: 'ev', offerId: 'vip', quantity: 2 } as never);
    expect(Number(r.adjustedPrice)).toBeLessThan(1800);
  });

  it('un precio nuevo arriba del tope viejo del evento se cobra completo', async () => {
    const r = await serviceFor(false, 30, 500).calculatePrice({ eventId: 'ev', offerId: 'vip', quantity: 1 } as never);
    expect(Number(r.adjustedPrice)).toBe(1800);
  });
});
