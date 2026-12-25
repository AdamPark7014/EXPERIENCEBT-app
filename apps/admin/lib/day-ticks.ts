/**
 * Qué días llevan número en el teléfono: el primero, el último y cada cambio de mes; entre ellos, uno de cada
 * cinco siempre que no quede encimado con esos.
 */
export function majorTicks(dates: readonly string[]): Set<number> {
  const fixed = dates.flatMap((d, i) => (i === 0 || i === dates.length - 1 || d.slice(0, 7) !== dates[i - 1]!.slice(0, 7) ? [i] : []));
  const picked = fixed.filter((tick, n) => n === 0 || n === fixed.length - 1 || tick - fixed[n - 1]! > 2);
  for (let i = 5; i < dates.length; i += 5) if (picked.every((tick) => Math.abs(tick - i) > 2)) picked.push(i);
  return new Set(picked);
}
