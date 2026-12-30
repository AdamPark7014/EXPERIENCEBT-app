/* Recintos de plantilla: cada boleto con su zona y su cupo, sin butacas repetidas, siempre igual y con su ficha. */
const assert = require('node:assert/strict');
const { generateEventMap, CENTROS_RECINTO, PLANTILLA_DE } = require('../dist/index.js');
const Z = (zone, capacity, seated, position, priceRank) => ({ zone, name: zone, capacity, seated, position, priceRank });
const juegos = {
  sentados: [Z('a', 200, true, 'front', 1), Z('b', 600, true, 'center', 2), Z('c', 400, true, 'balcony', 3)],
  mixto: [Z('a', 300, true, 'front', 1), Z('b', 2500, false, 'center', 2), Z('c', 900, true, 'back', 3)],
  uno: [Z('a', 5000, false, 'center', 1)],
  lados: [Z('a', 90, true, 'left', 1), Z('b', 90, true, 'right', 1), Z('c', 700, false, 'back', 2)],
};
const base = (s) => s.slug.replace(/~\d+$/, '');
for (const [shape, id] of Object.entries(PLANTILLA_DE)) {
  if (id === 'coliseo') continue;
  for (const centro of CENTROS_RECINTO[id]) for (const [juego, zones] of Object.entries(juegos)) {
    const hacer = () => generateEventMap({ shape, zones, ficha: { centro, colores: [], momento: 'tarde' } }, { accent: '#1f4fd8', idPrefix: 'x' }).mapData;
    const m = hacer();
    const caso = `${shape} ${centro} ${juego}`;
    assert.deepEqual(m, hacer(), caso);
    assert.equal(m.venue.plantilla.id, id, caso);
    assert.equal(m.venue.plantilla.centro, centro, caso);
    assert.deepEqual([...new Set(m.sections.map(base))].sort(), zones.map((z) => z.zone).sort(), caso);
    for (const z of zones) assert.equal(m.sections.filter((s) => base(s) === z.zone).reduce((n, s) => n + s.capacity, 0), z.capacity, `${caso} ${z.zone}`);
    const ids = m.sections.flatMap((s) => s.seats.map((a) => a.id));
    assert.equal(new Set(ids).size, ids.length, caso);
    // El boleto dice zona, fila y número: no puede haber dos iguales.
    const nombres = m.sections.flatMap((s) => s.seats.map((a) => `${s.name} ${a.label}`));
    assert.equal(new Set(nombres).size, nombres.length, `${caso}: lugares con el mismo nombre`);
    for (const s of m.sections) for (const a of s.seats) assert.ok(a.label.startsWith(`${a.row}-`), `${caso} ${a.label}`);
  }
}
console.log('recintos ok');
