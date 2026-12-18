/* Cambios por zona: aforo exacto, sin tocar las demás, y lo que no se puede se dice. */
const assert = require('node:assert/strict');
const { applyZoneOps, generateFromPlan, listZones, mapCapacity } = require('../dist/index.js');

const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const zone = (name, seated, capacity, blocks) => ({ name, seated, capacity, level: 0, points: blocks[0], blocks });
const map = generateFromPlan(
  {
    capacity: 2300,
    stage: { x: 300, y: 20, width: 400, height: 80 },
    stageKind: 'stage',
    faithful: true,
    aspect: 1,
    zones: [
      zone('VIP', true, 300, [box(100, 150, 480, 300), box(520, 150, 900, 300)]),
      zone('Balcón', true, 500, [box(100, 330, 900, 560)]),
      zone('Pista', false, 1500, [box(100, 600, 900, 950)]),
    ],
  },
  { idPrefix: 't' },
);
const cap = (m, name) => listZones(m).find((z) => z.name === name)?.capacity;
const unique = (m) => {
  const ids = m.sections.flatMap((s) => s.seats.map((x) => x.id));
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  for (const s of m.sections) assert.equal(new Set(s.seats.map((x) => x.label)).size, s.seats.length, 'etiquetas repetidas');
  assert.equal(new Set(m.sections.map((s) => s.slug)).size, m.sections.length, 'slugs repetidos');
};
const extent = (m, name) => {
  const p = m.sections.filter((s) => s.name === name).flatMap((s) => s.seats);
  return [Math.min(...p.map((s) => s.x)), Math.max(...p.map((s) => s.x)), Math.min(...p.map((s) => s.y)), Math.max(...p.map((s) => s.y))];
};

assert.equal(mapCapacity(map), 2300);
for (const n of [1, 7, 120, 299, 301, 450, 600]) {
  const r = applyZoneOps(map, [{ op: 'capacity', zone: 'vip', capacity: n }]);
  assert.equal(cap(r.mapData, 'VIP'), n);
  assert.equal(cap(r.mapData, 'Balcón'), 500);
  unique(r.mapData);
  if (n >= 120) {
    extent(r.mapData, 'VIP').forEach((v, i) => assert.ok(Math.abs(v - extent(map, 'VIP')[i]) < 45, `VIP ${n} se salió de su bloque`));
  }
}

const many = applyZoneOps(map, [
  { op: 'rename', zone: 'balcon', name: 'Mezzanine' },
  { op: 'remove', zone: 'Pista' },
  { op: 'add', name: 'Palcos', capacity: 80, seated: true, place: 'derecha' },
  { op: 'add', name: 'General', capacity: 900, seated: false, place: 'atras' },
  { op: 'remove', zone: 'No existe' },
]);
assert.deepEqual(listZones(many.mapData).map((z) => [z.name, z.capacity]), [['VIP', 300], ['Mezzanine', 500], ['Palcos', 80], ['General', 900]]);
assert.equal(many.done.length, 4);
assert.deepEqual(many.skipped, ['No encontré la zona «No existe».']);
unique(many.mapData);

const total = applyZoneOps(map, [{ op: 'total', capacity: 3001 }]);
assert.equal(mapCapacity(total.mapData), 3001);

const kind = applyZoneOps(map, [{ op: 'kind', zone: 'VIP', seated: false }, { op: 'kind', zone: 'Pista', seated: true }]);
assert.deepEqual(listZones(kind.mapData).map((z) => [z.kind, z.capacity]), [['standing', 300], ['seated', 500], ['seated', 1500]]);
unique(kind.mapData);

const merged = applyZoneOps(map, [{ op: 'merge', zone: 'VIP', into: 'Balcón' }]);
assert.deepEqual(listZones(merged.mapData).map((z) => [z.name, z.capacity]), [['Balcón', 800], ['Pista', 1500]]);
unique(merged.mapData);

// El orden de las butacas no se guarda en la base: revueltas debe dar lo mismo.
const shuffled = { ...map, sections: map.sections.map((s) => ({ ...s, seats: [...s.seats].reverse() })) };
assert.equal(cap(applyZoneOps(shuffled, [{ op: 'capacity', zone: 'VIP', capacity: 260 }]).mapData, 'VIP'), 260);
assert.equal(mapCapacity(map), 2300, 'el mapa original no se toca');
console.log('ok zone-ops');
