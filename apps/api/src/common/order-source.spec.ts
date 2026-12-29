import { cleanSource } from './order-source';

describe('cleanSource', () => {
  it('junta las formas de escribir el mismo medio', () => {
    expect(cleanSource('Instagram')).toBe('instagram');
    expect(cleanSource(' Volante Zócalo ')).toBe('volante-zocalo');
  });

  it('ignora lo que no se entiende', () => {
    for (const value of [undefined, null, 7, '', '¿?', {}]) expect(cleanSource(value)).toBeUndefined();
  });

  it('acorta sin dejar guiones sueltos', () => {
    expect(cleanSource(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });
});
