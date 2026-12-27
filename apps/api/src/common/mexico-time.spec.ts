import { mexicoTrunc, startOfMexicoDay, startOfMexicoMonth, startOfMexicoWeek } from './mexico-time';

describe('horario de México', () => {
  // Sábado 26 de diciembre, 11:29 p. m. en Puebla; en UTC ya es domingo 27.
  const night = new Date('2026-12-27T05:29:00Z');

  it('una venta de la noche sigue siendo de ese día', () => {
    expect(startOfMexicoDay(night).toISOString()).toBe('2026-12-26T06:00:00.000Z');
    expect(startOfMexicoDay(night, 1).toISOString()).toBe('2026-12-27T06:00:00.000Z');
  });

  it('la semana empieza el domingo de México, no el de UTC', () => {
    expect(startOfMexicoWeek(night).toISOString()).toBe('2026-12-20T06:00:00.000Z');
  });

  it('la última noche del año cuenta en diciembre', () => {
    const newYearsEve = new Date('2027-01-01T04:00:00Z');
    expect(startOfMexicoMonth(newYearsEve).toISOString()).toBe('2026-12-01T06:00:00.000Z');
    expect(startOfMexicoMonth(newYearsEve, 1).toISOString()).toBe('2027-01-01T06:00:00.000Z');
  });

  it('agrupa en SQL con el mismo corte', () => {
    expect(mexicoTrunc('day', 'o."createdAt"')).toBe(
      `(date_trunc('day', o."createdAt" - interval '6 hours') + interval '6 hours')`,
    );
  });
});
