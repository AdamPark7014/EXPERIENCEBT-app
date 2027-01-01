import { splitPassPrice } from './season-split';

describe('Precio del abono repartido por fecha', () => {
  const cents = (parts: number[]) => parts.reduce((sum, p) => sum + Math.round(p * 100), 0);

  it('en proporción al precio de cada boleto', () => {
    expect(splitPassPrice(900, [200, 400, 600])).toEqual([150, 300, 450]);
  });

  it('siempre suma el precio exacto', () => {
    expect(splitPassPrice(100, [1, 1, 1])).toEqual([33.33, 33.33, 33.34]);
    for (const price of [0.01, 99.99, 1234.57]) expect(cents(splitPassPrice(price, [10, 33.3, 7, 0]))).toBe(Math.round(price * 100));
  });

  it('con boletos sin precio, partes iguales', () => {
    expect(splitPassPrice(300, [0, 0, 0])).toEqual([100, 100, 100]);
  });
});
