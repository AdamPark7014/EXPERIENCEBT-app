import { MAX_STATIONS, isEmail, normalizePlan, parseExpressText, stationLogin } from './express-plan';

const names = (p: { stations: { name: string }[] }) => p.stations.map((s) => s.name);

describe('alta exprés: intérprete sin IA', () => {
  it('entiende el ejemplo del prototipo', () => {
    const raw = parseExpressText('2 taquillas, puerta General y puerta VIP, un supervisor. La contadora es Ana. Solo el día del evento.');
    const plan = normalizePlan(raw);
    expect(names(plan)).toEqual(['Taquilla 1', 'Taquilla 2', 'Puerta General', 'Puerta VIP']);
    expect(plan.stations.map((s) => s.role)).toEqual(['TAQUILLA', 'TAQUILLA', 'SCANNER', 'SCANNER']);
    expect(plan.people).toEqual([
      { kind: 'person', role: 'VENUE_MANAGER', name: 'Supervisión 1', email: null },
      { kind: 'person', role: 'OFFICE', name: 'Ana', email: null },
    ]);
    expect(plan.notes).toContain('Los accesos quedan limitados a este evento.');
  });

  it('cantidades en letra y estaciones nombradas tras dos puntos', () => {
    const plan = normalizePlan(parseExpressText('tres taquillas\n2 puertas: Norte y Sur'));
    expect(names(plan)).toEqual(['Taquilla 1', 'Taquilla 2', 'Taquilla 3', 'Puerta Norte', 'Puerta Sur']);
  });

  it('toma el correo de la persona aunque venga aparte', () => {
    const plan = normalizePlan(parseExpressText('La contadora es Ana Pérez, ana@cliente.mx; la supervisora es Sara Paz sara@cliente.mx'));
    expect(plan.people).toEqual([
      { kind: 'person', role: 'OFFICE', name: 'Ana Pérez', email: 'ana@cliente.mx' },
      { kind: 'person', role: 'VENUE_MANAGER', name: 'Sara Paz', email: 'sara@cliente.mx' },
    ]);
  });

  it('dice lo que no entendió en vez de inventar', () => {
    const plan = parseExpressText('2 taquillas, un mago con sombrero');
    expect(plan.stations).toHaveLength(2);
    expect(plan.notes.join(' ')).toContain('No entendí «un mago con sombrero»');
  });
});

describe('alta exprés: normalización', () => {
  it('sigue la numeración que ya existe y no repite estaciones', () => {
    const plan = normalizePlan(
      { stations: [{ role: 'TAQUILLA', name: '' }, { role: 'TAQUILLA', name: '' }, { role: 'SCANNER', name: 'Puerta VIP' }] },
      ['Taquilla 1', 'Taquilla 2', 'Puerta VIP'],
    );
    expect(names(plan)).toEqual(['Taquilla 3', 'Taquilla 4']);
    expect(plan.notes).toContain('Una estación ya existía y no se repite.');
  });

  it('salta un número ocupado por un nombre igual', () => {
    expect(names(normalizePlan({ stations: [{ role: 'TAQUILLA', name: '' }] }, ['taquilla 1']))).toEqual(['Taquilla 2']);
  });

  it('aplica el tope de estaciones', () => {
    const plan = normalizePlan({ stations: Array.from({ length: 70 }, () => ({ role: 'SCANNER', name: '' })) });
    expect(plan.stations).toHaveLength(MAX_STATIONS);
    expect(plan.notes.join(' ')).toContain('se quitaron 10');
  });

  it('descarta correos inválidos o repetidos y lo avisa', () => {
    const plan = normalizePlan({
      people: [
        { role: 'OFFICE', name: 'Ana', email: 'ana@@x' },
        { role: 'VENUE_MANAGER', name: 'Sara', email: 'SARA@x.mx' },
        { role: 'VENUE_MANAGER', name: 'Otra', email: 'sara@x.mx' },
      ],
    });
    expect(plan.people.map((p) => p.email)).toEqual([null, 'sara@x.mx', null]);
    expect(plan.notes.join(' ')).toContain('no es válido');
    expect(plan.notes.join(' ')).toContain('venía dos veces');
  });

  it('ignora basura de la IA y limpia nombres', () => {
    const plan = normalizePlan({ stations: [null, 3, { role: 'HACK', name: '  <b>Caja</b>   Norte ' }], people: 'x', notes: [1, 'ok'] });
    expect(plan.stations).toEqual([{ kind: 'station', role: 'TAQUILLA', name: 'bCaja/b Norte' }]);
    expect(plan.people).toEqual([]);
    expect(plan.notes).toEqual(['ok']);
  });
});

it('el usuario de estación es estable y no es un correo de persona', () => {
  expect(stationLogin('Puerta VIP', 'cmxpun9bl00047dzgetst8cfz')).toBe('puerta-vip.etst8cfz@estaciones.experiencebt.com.mx');
  expect(stationLogin('Taquilla Ñandú', 'evt_000001')).toBe('taquilla-nandu.t_000001@estaciones.experiencebt.com.mx');
  expect(isEmail('a@b.mx')).toBe(true);
  expect(isEmail('a@b')).toBe(false);
});
