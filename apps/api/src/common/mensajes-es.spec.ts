import { enEspanol } from './mensajes-es';

describe('enEspanol', () => {
  it('traduce lo que ve el comprador', () => {
    expect(enEspanol('Not enough tickets')).toMatch(/Ya no quedan tantos boletos/);
    expect(enEspanol('Invalid or expired holds')).toMatch(/apartado/);
  });
  it('dice la fila y el número, nunca el id interno', () => {
    expect(enEspanol('Seat evt-1-vip-A-12 not available')).toBe('El asiento A-12 ya no está disponible. Elige otro.');
    expect(enEspanol('Seat cmx9 not available')).not.toContain('cmx9');
  });
  it('deja igual lo que no conoce', () => {
    expect(enEspanol('Esa persona ya no está en el equipo.')).toBe('Esa persona ya no está en el equipo.');
  });
});
