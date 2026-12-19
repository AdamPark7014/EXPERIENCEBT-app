import { formatSaleOpening } from './sale-window.service';

describe('formatSaleOpening', () => {
  it('dice el día y la hora del evento, no la fecha ISO en UTC', () => {
    expect(formatSaleOpening('2027-01-15T16:00:00.000Z', 'America/Mexico_City')).toBe(
      'viernes 15 de enero a las 10:00 h',
    );
  });
  it('usa la hora de México si la zona del evento no sirve', () => {
    expect(formatSaleOpening('2027-01-15T16:00:00.000Z', 'Nowhere/Bad')).toContain('10:00 h');
  });
});
