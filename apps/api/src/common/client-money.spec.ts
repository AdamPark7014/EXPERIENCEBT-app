import { clientMoney } from './client-money';

describe('clientMoney', () => {
  it('no le paga al cliente parte de nuestro cargo por servicio', () => {
    // 10 boletos de $50 con $20 de cargo y 10 % de comisión: le tocan $450, no 90 % de $520.
    expect(clientMoney({ totalAmount: 520, fees: 20, taxAmount: 0, commissionAmount: 50 })).toEqual({
      gross: 500,
      commission: 50,
      net: 450,
    });
  });

  it('quita el impuesto y suma sin errores de decimales', () => {
    expect(clientMoney({ totalAmount: '0.30', fees: '0.10', taxAmount: '0.10', commissionAmount: 0 })).toEqual({
      gross: 0.1,
      commission: 0,
      net: 0.1,
    });
  });

  it('sin ventas o con puras cortesías da cero', () => {
    const zero = { gross: 0, commission: 0, net: 0 };
    expect(clientMoney({ totalAmount: null })).toEqual(zero);
    expect(clientMoney({ totalAmount: 0, fees: 0, taxAmount: 0, commissionAmount: 0 })).toEqual(zero);
  });
});
