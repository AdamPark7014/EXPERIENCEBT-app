import { compareWithOfficial, homologateName, officialZones, planNotes, venueName, type Palco4Recinto } from './palco4';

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
});
