import { EventSchedulingService, type SeriesTemplate } from './event-scheduling.service';

type OffersOf = (template: SeriesTemplate) => Array<{ name: string; basePrice: number; quantity: number }>;

const service = Object.create(EventSchedulingService.prototype) as unknown as { offersOf: OffersOf };

describe('tipos de boleto al crear un evento', () => {
  it('sin lista, sale un solo tipo con el cupo completo', () => {
    expect(service.offersOf({ capacity: 500, basePrice: 200, zoneName: 'General' })).toEqual([
      { name: 'General', basePrice: 200, quantity: 500 },
    ]);
  });

  it('respeta el precio y la cantidad de cada tipo', () => {
    const offers = [
      { name: ' General ', basePrice: 400, quantity: 1500 },
      { name: 'VIP', basePrice: 1200, quantity: 100 },
    ];
    expect(service.offersOf({ capacity: 1600, basePrice: 400, offers })).toEqual([
      { name: 'General', basePrice: 400, quantity: 1500 },
      { name: 'VIP', basePrice: 1200, quantity: 100 },
    ]);
  });

  it('no acepta dos tipos con el mismo nombre', () => {
    const offers = [
      { name: 'VIP', basePrice: 400, quantity: 10 },
      { name: 'vip ', basePrice: 500, quantity: 10 },
    ];
    expect(() => service.offersOf({ capacity: 20, basePrice: 400, offers })).toThrow('nombre distinto');
  });
});
