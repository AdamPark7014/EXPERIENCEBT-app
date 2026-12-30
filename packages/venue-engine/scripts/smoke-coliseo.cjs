/* Plantilla coliseo: cada boleto con su zona, sin butacas repetidas ni encimadas, y siempre igual. */
const assert = require('node:assert/strict');
const { generateEventMap, butacasColiseo, repartirColiseo } = require('../dist/index.js');
const Z = (zone, capacity, seated, position, priceRank) => ({ zone, name: zone, capacity, seated, position, priceRank });
const casos = {
  basquet: [Z('cancha', 300, true, 'front', 1), Z('preferente', 1800, true, 'center', 2), Z('general', 4000, true, 'balcony', 3)],
  box: [Z('ringside', 380, true, 'front', 1), Z('izq', 900, true, 'left', 2), Z('der', 900, true, 'right', 2), Z('general', 3000, false, 'back', 3)],
  concierto: [Z('oro', 500, false, 'front', 1), Z('pista', 1500, false, 'center', 2), Z('baja', 2000, true, 'back', 3), Z('alta', 3000, true, 'balcony', 4)],
  sentado: [Z('vip', 300, true, 'front', 1), Z('general', 900, true, 'balcony', 2)],
};
for (const [caso, zones] of Object.entries(casos)) {
  const centro = caso === 'sentado' ? 'concierto' : caso;
  const uno = generateEventMap({ shape: 'coliseo', zones, ficha: { centro } }, { accent: '#1f4fd8', idPrefix: 'x' }).mapData;
  const dos = generateEventMap({ shape: 'coliseo', zones, ficha: { centro } }, { accent: '#1f4fd8', idPrefix: 'x' }).mapData;
  assert.deepEqual(uno, dos);
  assert.equal(uno.venue.plantilla.centro, centro);
  const llaves = new Set(uno.sections.map((s) => s.slug.replace(/~\d+$/, '')));
  assert.deepEqual([...llaves].sort(), zones.map((z) => z.zone).sort());
  for (const z of zones) {
    const suyas = uno.sections.filter((s) => s.slug.replace(/~\d+$/, '') === z.zone);
    assert.equal(suyas.reduce((n, s) => n + s.capacity, 0), z.capacity, `${centro} ${z.zone}`);
  }
  const ids = uno.sections.flatMap((s) => s.seats.map((a) => a.id));
  assert.equal(new Set(ids).size, ids.length);
  const nombres = uno.sections.flatMap((s) => s.seats.map((a) => `${s.name} ${a.label}`));
  assert.equal(new Set(nombres).size, nombres.length, `${centro}: lugares con el mismo nombre`);
  const cuadros = new Map();
  for (const s of uno.sections) for (const a of s.seats) {
    const k = `${Math.round(a.x / 11)},${Math.round(a.y / 11)}`;
    assert.ok(!cuadros.has(k) || Math.hypot(cuadros.get(k).x - a.x, cuadros.get(k).y - a.y) > 15, `${centro} encimadas ${a.id}`);
    cuadros.set(k, a);
  }
  console.log(centro, uno.sections.length, 'tramos', ids.length, 'butacas', Math.round(JSON.stringify(uno).length / 1024), 'KB', repartirColiseo(zones, centro).map((l) => `${l.zona.zone}:${l.piso ? 'piso' : l.filas}`).join(' '));
}
// Un solo boleto llena todo; 24 boletos caben.
assert.ok(generateEventMap({ shape: 'coliseo', zones: [Z('g', 100, true, 'center', 1)] }).mapData.sections.length);
const muchas = Array.from({ length: 24 }, (_, i) => Z(`z${i}`, 100, true, ['front', 'center', 'back', 'balcony'][i % 4], i));
assert.equal(new Set(generateEventMap({ shape: 'coliseo', zones: muchas, ficha: { centro: 'basquet' } }).mapData.sections.map((s) => s.slug.replace(/~\d+$/, ''))).size, 24);
assert.ok(butacasColiseo('basquet').length > 6000);
console.log('coliseo ok');
