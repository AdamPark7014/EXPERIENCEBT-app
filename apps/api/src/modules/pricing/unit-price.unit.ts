import { posPrices, unitPrice, type PricedEvent, type PricedOffer } from './unit-price';

const now = new Date('2027-04-01T18:00:00Z');
const day = 86_400_000;
const at = (days: number) => new Date(now.getTime() + days * day);
const event = (extra: Partial<PricedEvent> = {}): PricedEvent => ({
  status: 'SCHEDULED',
  startsAt: at(45),
  endsAt: at(46),
  enableDynamic: false,
  metadata: {},
  salePhases: [],
  ...extra,
});
const offer = (extra: Partial<PricedOffer> = {}): PricedOffer => ({
  basePrice: 300,
  cashPrice: null,
  totalQuantity: 100,
  soldQuantity: 0,
  ...extra,
});
const phase = (extra: object = {}) => ({
  id: 'f',
  name: 'Preventa',
  kind: 'PRESALE' as const,
  startsAt: at(-1),
  endsAt: at(1),
  code: null,
  channels: [],
  discountPercent: 10,
  ...extra,
});

describe('precio por forma de pago', () => {
  it('en taquilla el efectivo paga su precio y la tarjeta el normal', () => {
    expect(posPrices(event(), offer({ cashPrice: 270 }), now)).toEqual({ CASH: 270, CARD: 300 });
  });

  it('sin precio en efectivo, ambos pagan lo mismo', () => {
    expect(posPrices(event(), offer(), now)).toEqual({ CASH: 300, CARD: 300 });
  });

  it('en línea nunca aplica el precio en efectivo, diga lo que diga la petición', () => {
    expect(unitPrice(event(), offer({ cashPrice: 270 }), { channel: 'WEB', paymentMethod: 'CASH', now }).unit).toBe(300);
    expect(unitPrice(event(), offer({ cashPrice: 270 }), { paymentMethod: 'CASH', now }).unit).toBe(300);
  });

  it('un precio en efectivo de 0 es gratis, no «sin precio»', () => {
    expect(posPrices(event(), offer({ cashPrice: 0 }), now).CASH).toBe(0);
  });

  it('suma el cargo por boleto solo si el evento lo cobra en taquilla', () => {
    const fee = (channels: string[]) => event({ metadata: { serviceFee: { perTicket: 5, channels } } });
    expect(posPrices(fee(['WEB']), offer(), now).CARD).toBe(300);
    expect(posPrices(fee(['WEB', 'TAQUILLA']), offer({ cashPrice: 270 }), now)).toEqual({ CASH: 275, CARD: 305 });
  });
});

describe('descuento de la fase de venta', () => {
  it('aplica en todos los canales y también al efectivo', () => {
    const e = event({ salePhases: [phase()] });
    expect(unitPrice(e, offer(), { now }).unit).toBe(270);
    expect(posPrices(e, offer({ cashPrice: 250 }), now)).toEqual({ CASH: 225, CARD: 270 });
  });

  it('no aplica fuera de sus fechas ni en un canal que la fase no incluye', () => {
    expect(unitPrice(event({ salePhases: [phase({ endsAt: at(-0.5) })] }), offer(), { now }).unit).toBe(300);
    const soloWeb = event({ salePhases: [phase({ channels: ['WEB'] })] });
    expect(unitPrice(soloWeb, offer(), { now, channel: 'WEB' }).unit).toBe(270);
    expect(unitPrice(soloWeb, offer(), { now, channel: 'TAQUILLA' }).unit).toBe(300);
  });

  it('una fase con código solo cuenta mientras la venta general sigue cerrada', () => {
    const conCodigo = [phase({ code: 'SOCIO' })];
    expect(unitPrice(event({ salePhases: conCodigo }), offer(), { now }).unit).toBe(300);
    expect(unitPrice(event({ salePhases: conCodigo, salesStartAt: at(2) }), offer(), { now }).unit).toBe(270);
  });
});

describe('precio dinámico', () => {
  it('cada zona se mueve alrededor de su propio precio', () => {
    const e = event({ enableDynamic: true, startsAt: at(0.5), endsAt: at(1) });
    expect(unitPrice(e, offer({ basePrice: 50 }), { now }).unit).toBeLessThanOrEqual(125);
  });

  it('un boleto gratis sigue gratis', () => {
    expect(unitPrice(event({ enableDynamic: true }), offer({ basePrice: 0 }), { now }).unit).toBe(0);
  });
});
