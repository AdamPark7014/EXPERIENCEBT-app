import { catalogName, uniqueCatalog } from './catalog-unique';
import type { Palco4Recinto, Palco4Sala } from './palco4';

const sala = (id: number, n: string, aforo: number, plan = true): Palco4Sala => ({ id, n, aforo, g: [], ...(plan ? { png: 'x' } : {}) });
const recinto = (id: number, n: string, salas: Palco4Sala[], more: Partial<Palco4Recinto> = {}): Palco4Recinto => ({ id, n, salas, ...more });
const kept = (r: Palco4Recinto[]) => uniqueCatalog(r).groups.map((g) => g.keep.s.id);

describe('uniqueCatalog: un recinto, una versión', () => {
  it('se queda con el año más nuevo y, sin año, con el id más alto', () => {
    expect(kept([recinto(1, 'Pastor', [sala(60, 'ULTIMO 2024', 520), sala(73, '2025', 520), sala(75, '460 pax', 460)])])).toEqual([73]);
    expect(kept([recinto(1, 'Metro', [sala(10, 'Metro', 5495), sala(30, 'Metro VIP', 5495), sala(20, 'Metro ballet', 5495)])])).toEqual([30]);
  });

  it('prefiere la que trae plano útil y no toma un acomodo recortado', () => {
    expect(kept([recinto(1, 'Principal', [sala(1298, 'Principal (7)', 650), sala(1299, 'general 2025', 630), sala(1400, 'X', 650, false)])])).toEqual([1298]);
    expect(kept([recinto(1, 'Valle', [sala(58, 'Valle', 910), sala(59, 'Valle dos lugares', 182)])])).toEqual([58]);
  });

  it('un día suelto o «sin numeración» no es otro recinto', () => {
    expect(kept([recinto(1, 'Calera', [sala(5, 'Calera', 3000), sala(8, 'Calera SABADO', 3728), sala(9, 'sin numeracion', 3728)])])).toEqual([5]);
    const only = uniqueCatalog([recinto(1, 'Calera', [sala(8, 'SABADO', 3728), sala(9, 'DOMINGO', 3416)])]).groups[0]!;
    expect(only.keep.s.id).toBe(8);
    expect(only.doubt).toContain('por día');
  });

  it('junta recintos dados de alta dos veces en el mismo lugar, no los vecinos', () => {
    const at = { lat: 19.055241, lng: -98.1834988 };
    const out = uniqueCatalog([
      recinto(1, 'Centro Expositor', [sala(1, 'A', 5700)], at),
      recinto(2, 'Estadio 1', [sala(2, 'Estadio 1', 3004, false)], at),
      recinto(3, 'Teatro CCU', [sala(3, 'Teatro', 618)], { lat: 19.056241, lng: -98.1834988 }),
    ]);
    expect(out.groups.map((g) => g.keep.s.id)).toEqual([1, 3]);
    expect(out.groups[0]!.drop[0]!.reason).toBe('mismo lugar, dado de alta aparte');
  });

  it('deja fuera las de prueba y la venta en línea', () => {
    const out = uniqueCatalog([recinto(35, 'Teatro Test', [sala(1, 'prueba menta', 294)]), recinto(44, 'Online venue', [sala(2, 'Online', 99999, false)])]);
    expect(out.groups).toHaveLength(0);
    expect(out.excluded.map((e) => e.s.id)).toEqual([1, 2]);
  });

  it('usa el nombre del recinto, no el del acomodo', () => {
    expect(catalogName(recinto(9, 'PLAZA DE TOROS  " EL RELICARIO " ', []))).toBe('Plaza de Toros «El Relicario»');
    expect(catalogName(recinto(9, 'VALQUIRICO', []))).toBe('Valquirico');
  });
});
