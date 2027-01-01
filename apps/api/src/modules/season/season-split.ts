/**
 * Reparte el precio de un abono entre sus fechas, en proporción a lo que cuesta cada boleto por separado: así cada
 * evento reporta lo suyo y cancelar una fecha devuelve su parte. En centavos; lo que sobra del redondeo va a la última.
 */
export function splitPassPrice(price: number, regularPrices: number[]): number[] {
  const total = Math.round(price * 100);
  const weight = regularPrices.reduce((sum, p) => sum + p, 0);
  let left = total;
  return regularPrices.map((regular, i) => {
    const share =
      i === regularPrices.length - 1
        ? left
        : Math.floor(weight > 0 ? (total * regular) / weight : total / regularPrices.length);
    left -= share;
    return share / 100;
  });
}
