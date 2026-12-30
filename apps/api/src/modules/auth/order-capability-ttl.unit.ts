import {
  issueOrderCapabilityToken,
  orderCapabilityTtlSec,
  verifyOrderCapabilityToken,
} from './order-capability';
import { OrdersService } from '../orders/orders.service';

const DAY = 86_400;

function claims(token: string): { iat: number; exp: number } {
  const body = token.split('.')[0];
  return JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
}

describe('orderCapabilityTtlSec', () => {
  const now = Date.UTC(2027, 0, 15, 16, 0, 0); // venta abre 15-01-2027

  it('dura hasta un día después del fin del evento', () => {
    const endsAt = new Date(Date.UTC(2027, 4, 10, 8, 0, 0)); // fin de la feria
    expect(orderCapabilityTtlSec({ endsAt, startsAt: new Date(Date.UTC(2027, 3, 22)) }, now)).toBe(
      Math.ceil((endsAt.getTime() - now) / 1000) + DAY,
    );
  });

  it('sin endsAt usa startsAt; acepta cadenas ISO', () => {
    const startsAt = '2027-04-22T16:00:00.000Z';
    expect(orderCapabilityTtlSec({ startsAt, endsAt: null }, now)).toBe(
      Math.ceil((Date.parse(startsAt) - now) / 1000) + DAY,
    );
  });

  it('nunca menos de 45 días (evento cercano, pasado o sin fechas)', () => {
    expect(orderCapabilityTtlSec({ endsAt: new Date(now + 2 * DAY * 1000) }, now)).toBe(45 * DAY);
    expect(orderCapabilityTtlSec({ endsAt: new Date(now - 30 * DAY * 1000) }, now)).toBe(45 * DAY);
    expect(orderCapabilityTtlSec(undefined, now)).toBe(45 * DAY);
    expect(orderCapabilityTtlSec({ endsAt: 'no-fecha' }, now)).toBe(45 * DAY);
  });

  it('nunca más de 400 días (fecha mal capturada)', () => {
    expect(orderCapabilityTtlSec({ endsAt: '2099-01-01T00:00:00.000Z' }, now)).toBe(400 * DAY);
    const justUnder = new Date(now + 398 * DAY * 1000);
    expect(orderCapabilityTtlSec({ endsAt: justUnder }, now)).toBe(399 * DAY);
  });
});

describe('llave de POST /orders y lecturas de la orden', () => {
  const prev = process.env.JWT_SECRET;
  beforeAll(() => {
    process.env.JWT_SECRET = 'test-secret-only-for-unit-tests-0123456789abcdef';
  });
  afterAll(() => {
    process.env.JWT_SECRET = prev;
  });

  const service = Object.create(OrdersService.prototype) as OrdersService;

  it.each(['PENDING', 'COMPLETED', 'PARTIALLY_REFUNDED'])('orden %s: la llave vive hasta el fin del evento + 1 día, como la del correo', (status) => {
    const endsAt = new Date(Date.now() + 140 * DAY * 1000);
    const out = service.withCapabilityToken({
      id: 'o1',
      publicId: 'p1',
      status,
      event: { startsAt: new Date(Date.now() + 120 * DAY * 1000), endsAt },
    });
    const c = claims(out.capabilityToken);
    expect(c.exp - c.iat).toBeGreaterThanOrEqual(140 * DAY + DAY - 2);
    expect(c.exp - c.iat).toBeLessThanOrEqual(140 * DAY + DAY + 2);
    expect(verifyOrderCapabilityToken(out.capabilityToken, 'p1')).toBe(true);
  });

  it.each(['FAILED', 'CANCELLED', 'REFUNDED', undefined])(
    'orden %s (sin boletos o sin estado): 45 días aunque el evento sea lejano',
    (status) => {
      const c = claims(
        service.issueCapabilityToken({
          id: 'o1',
          publicId: 'p1',
          status,
          event: { endsAt: new Date(Date.now() + 140 * DAY * 1000) },
        }),
      );
      expect(c.exp - c.iat).toBe(45 * DAY);
    },
  );

  it('sin evento conocido sigue en 45 días', () => {
    const c = claims(service.issueCapabilityToken({ id: 'o1', publicId: 'p1' }));
    expect(c.exp - c.iat).toBe(45 * DAY);
  });

  it('el valor por omisión de issueOrderCapabilityToken no cambió', () => {
    const c = claims(issueOrderCapabilityToken({ id: 'o1', publicId: 'p1' }));
    expect(c.exp - c.iat).toBe(45 * DAY);
  });
});
