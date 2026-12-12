import { parseEventServiceFee, serviceFeeFor } from './pricing.types';

describe('cargo por servicio por evento', () => {
  it('2 pesos por boleto en línea (minuta: boleto de 50)', () => {
    const cfg = parseEventServiceFee({ serviceFee: { perTicket: 2 } });
    expect(serviceFeeFor(100, 2, 'WEB', cfg)).toBe(4);
  });
  it('no se cobra en taquilla salvo que se configure', () => {
    const cfg = parseEventServiceFee({ serviceFee: { perTicket: 2 } });
    expect(serviceFeeFor(50, 1, 'TAQUILLA', cfg)).toBe(0);
    const both = parseEventServiceFee({ serviceFee: { perTicket: 2, channels: ['web', 'taquilla'] } });
    expect(serviceFeeFor(50, 1, 'TAQUILLA', both)).toBe(2);
  });
  it('fijo + porcentaje', () => {
    const cfg = parseEventServiceFee({ serviceFee: { perTicket: 1, rate: 0.05 } });
    expect(serviceFeeFor(200, 4, 'WEB', cfg)).toBe(14);
  });
  it('sin configuración usa la tasa del entorno', () => {
    expect(serviceFeeFor(100, 1, 'WEB', null, 0.1)).toBe(10);
    expect(parseEventServiceFee({})).toBeNull();
  });
  it('ignora valores absurdos', () => {
    const cfg = parseEventServiceFee({ serviceFee: { perTicket: -5, rate: 3 } });
    expect(cfg).toEqual({ perTicket: 0, rate: 0, channels: ['WEB', 'API'] });
  });
});
