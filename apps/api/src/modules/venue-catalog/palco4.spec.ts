import { briefFromZones, compareWithOfficial, homologateName, officialZones, planNotes, venueName, type Palco4Recinto } from './palco4';
import { generateFromPlan } from '@boletera/venue-engine';
import { summarizeMap } from '../ai-studio/map/map-studio.service';
import { reidMap } from './venue-catalog.service';

const recinto: Palco4Recinto = {
  id: 30,
  n: 'AUDITORIO CRIT PUEBLA',
  mun: 'PUEBLA',
  edo: 'Puebla',
  salas: [
    {
      id: 101,
      n: 'CCU',
      aforo: 1089,
      g: [{ n: 'Planta', z: [['GRAN VIP', 60, 1, '#1d9f3e', 1, '', ''], ['GENERAL', 1029, 0, '#495be4', 2, '', '']] }],
    },
    { id: -30, n: 'Productos', aforo: 0, g: [] },
  ],
};

describe('palco4 → catálogo', () => {
  it('homologa nombres en mayúsculas y respeta siglas', () => {
    expect(homologateName('AUDITORIO CRIT PUEBLA')).toBe('Auditorio CRIT Puebla');
    expect(homologateName('ATRIO DE LA CATEDRAL DE PUEBLA')).toBe('Atrio de la Catedral de Puebla');
    expect(homologateName('Teatro Principal')).toBe('Teatro Principal');
    expect(homologateName('AUDITORIO METROPOLITANO PUEBLA ballet')).toBe('Auditorio Metropolitano Puebla ballet');
    expect(homologateName('Auditorio Explanada PueblA RING')).toBe('Auditorio Explanada Puebla Ring');
    expect(homologateName('Complejo Cultural Universitario · CCU sin B')).toBe('Complejo Cultural Universitario · CCU sin B');
  });

  it('nombra el recinto sin repetir la sala cuando solo hay una', () => {
    expect(venueName(recinto, recinto.salas[0]!)).toBe('Auditorio CRIT Puebla');
  });

  it('pasa el aforo y las zonas oficiales a las indicaciones del plano', () => {
    const notes = planNotes(recinto, recinto.salas[0]!);
    expect(notes).toContain('Aforo 1,089.');
    expect(notes).toContain('- Gran VIP · 60 · butacas numeradas');
    expect(notes).toContain('- General · 1029 · de pie');
  });

  it('califica la lectura contra lo oficial', () => {
    const official = officialZones(recinto.salas[0]!);
    const good = compareWithOfficial(official, [
      { name: 'Gran VIP', capacity: 60, kind: 'seated' },
      { name: 'General', capacity: 1029, kind: 'standing' },
    ]);
    expect(good.score).toBe(10);
    const bad = compareWithOfficial(official, [
      { name: 'Platea', capacity: 400, kind: 'seated' },
      { name: 'Gran VIP', capacity: 30, kind: 'standing' },
    ]);
    expect(bad.missing).toEqual(['General']);
    expect(bad.extra).toEqual(['Platea']);
    expect(bad.kindMismatches).toEqual(['Gran VIP']);
    expect(bad.score).toBeLessThan(5);
  });

  it('la copia para un cliente estrena ids y conserva lo demás', () => {
    const seat = { id: 'p4-1-0-0', label: 'A-1', x: 1, y: 2 };
    const map = { width: 10, height: 10, sections: [{ id: 'a', slug: 'vip', name: 'VIP', seats: [seat] }, { id: 'b', slug: 'vip~2', name: 'VIP', capacity: 40, seats: [] }] };
    const copy = reidMap(map as never, 'v9');
    expect(copy.sections.map((s) => [s.id, s.slug, s.capacity])).toEqual([['v9-sec-0', 'vip', undefined], ['v9-sec-1', 'vip~2', 40]]);
    expect(copy.sections[0]!.seats[0]).toEqual({ ...seat, id: 'v9-0-0' });
  });

  it('sin plano arma las zonas oficiales con su aforo exacto e ids propios de la sala', () => {
    const map = generateFromPlan(briefFromZones(recinto.salas[0]!), { idPrefix: 'p4-101' });
    expect(summarizeMap(map).summary.map((z) => [z.name, z.kind, z.capacity])).toEqual([
      ['Gran VIP', 'seated', 60],
      ['General', 'standing', 1029],
    ]);
    const other = generateFromPlan(briefFromZones(recinto.salas[0]!), { idPrefix: 'p4-102' });
    const ids = new Set(map.sections.flatMap((s) => s.seats.map((x) => x.id)));
    expect(other.sections.flatMap((s) => s.seats).some((x) => ids.has(x.id))).toBe(false);
  });
});
