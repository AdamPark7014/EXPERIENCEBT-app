import { afterRefund, clientMoney, groupMoney, keepsFee, partialRefunds, sumMoney } from './client-money';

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

describe('reembolso parcial', () => {
  const order = { totalAmount: 1100, fees: 100, taxAmount: 0, commissionAmount: 100, refunds: [{ amount: 440 }] };

  it('lo devuelto sale de los boletos y de la comisión, no del cargo por servicio', () => {
    const kept = afterRefund(order);
    expect(kept).toEqual({
      subtotal: 560, fees: 100, taxAmount: 0, commissionAmount: 56, totalAmount: 660, refunded: 440, share: 0.56, closed: false,
    });
    expect(clientMoney(kept)).toEqual({ gross: 560, commission: 56, net: 504 });
  });

  it('suma varios reembolsos, cuadra al centavo y nunca queda negativo', () => {
    const kept = afterRefund({ ...order, totalAmount: '100.01', fees: '9.09', refunds: [{ amount: '33.33' }, { amount: 10 }] });
    expect(kept.totalAmount).toBe(56.68);
    expect(Math.round((kept.subtotal + kept.fees) * 100)).toBe(5668);
    expect(clientMoney(afterRefund({ ...order, refunds: [{ amount: 5000 }] }))).toEqual({ gross: 0, commission: 0, net: 0 });
  });

  it('reembolsada sin el cargo: el cargo queda como ingreso nuestro y no cuenta como compra', async () => {
    const closed = { ...order, status: 'REFUNDED', refunds: [{ amount: 1000 }] };
    expect(keepsFee(closed)).toBe(true);
    const row = { organizationId: 'o', eventId: 'a', channel: 'WEB', currency: 'MXN', ...closed };
    const chargeback = { ...row, refunds: [{ amount: 440 }] };
    const withFee = { ...row, refunds: [{ amount: 1100 }] };
    const findMany = jest.fn().mockResolvedValue([row, chargeback, withFee]);
    const partials = await partialRefunds({ order: { findMany } } as never, {});
    expect(partials).toHaveLength(1);
    expect(groupMoney([], partials, ['eventId'])).toEqual([
      { eventId: 'a', _count: 0, _sum: { totalAmount: 100, fees: 100, taxAmount: 0, commissionAmount: 0 } },
    ]);
    expect(clientMoney(partials[0]!)).toEqual({ gross: 0, commission: 0, net: 0 });
  });

  it('entra en el grupo de su evento o abre uno nuevo', async () => {
    const row = { organizationId: 'o', eventId: 'a', channel: 'WEB', currency: 'MXN', ...order };
    const findMany = jest.fn().mockResolvedValue([row, { ...row, eventId: 'b' }]);
    const partials = await partialRefunds({ order: { findMany } } as never, { organizationId: 'o' });
    expect(findMany.mock.calls[0][0].where).toMatchObject({ organizationId: 'o', OR: [{ status: 'PARTIALLY_REFUNDED' }, { status: 'REFUNDED' }] });
    const groups = groupMoney(
      [{ eventId: 'a', _count: 2, _sum: { totalAmount: 220, fees: 20, taxAmount: 0, commissionAmount: 20 } }],
      partials,
      ['eventId'],
    );
    expect(groups).toEqual([
      { eventId: 'a', _count: 3, _sum: { totalAmount: 880, fees: 120, taxAmount: 0, commissionAmount: 76 } },
      { eventId: 'b', _count: 1, _sum: { totalAmount: 660, fees: 100, taxAmount: 0, commissionAmount: 56 } },
    ]);
    expect(sumMoney({ totalAmount: null }, partials).totalAmount).toBe(1320);
  });
});
