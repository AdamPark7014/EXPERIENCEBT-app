/* Mapa de zonas por evento: cada boleto queda en su zona, con su llave y su aforo. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateEventMap, planEventZones } = require('../dist/index.js');

const shows = {
  teatro: [
    { zone: 'vip', name: 'VIP', capacity: 120, seated: true, position: 'front', priceRank: 1 },
    { zone: 'preferente', name: 'Preferente', capacity: 400, seated: true, position: 'center', priceRank: 2 },
    { zone: 'general', name: 'General', capacity: 600, seated: true, position: 'back', priceRank: 3 },
    { zone: 'balcon', name: 'Balcón', capacity: 300, seated: true, position: 'balcony', priceRank: 4 },
  ],
  arena: [
    { zone: 'pista', name: 'Pista general', capacity: 2000, seated: false, position: 'front', priceRank: 2 },
    { zone: 'vip', name: 'VIP', capacity: 300, seated: true, position: 'front', priceRank: 1 },
    { zone: 'lat-izq', name: 'Lateral izquierdo', capacity: 500, seated: true, position: 'left', priceRank: 3 },
    { zone: 'lat-der', name: 'Lateral derecho', capacity: 500, seated: true, position: 'right', priceRank: 3 },
    { zone: 'gradas', name: 'Gradas', capacity: 1200, seated: true, position: 'back', priceRank: 4 },
  ],
  palenque: [
    { zone: 'ruedo', name: 'Primera fila', capacity: 200, seated: true, position: 'front', priceRank: 1 },
    { zone: 'numerado', name: 'Numerado', capacity: 900, seated: true, position: 'center', priceRank: 2 },
    { zone: 'general', name: 'General', capacity: 1400, seated: true, position: 'back', priceRank: 3 },
  ],
  explanada: [
    { zone: 'vip', name: 'VIP', capacity: 300, seated: false, position: 'front', priceRank: 1 },
    { zone: 'general', name: 'General', capacity: 3000, seated: false, position: 'back', priceRank: 2 },
  ],
  foro: [
    { zone: 'general', name: 'General de pie', capacity: 3000, seated: false, position: 'front', priceRank: 2 },
    { zone: 'mesas', name: 'Mesas VIP', capacity: 160, seated: true, position: 'back', priceRank: 1 },
  ],
};

const out = path.join(__dirname, '..', '.smoke-out');
fs.mkdirSync(out, { recursive: true });

for (const [shape, zones] of Object.entries(shows)) {
  if (shape === 'explanada') {
    const { mapData } = generateEventMap({ shape, zones }, {});
    assert.equal(mapData.venue.setting, 'open-air', 'explanada: al aire libre');
    assert.ok(mapData.venue.furniture.some((f) => f.type === 'food-truck'), 'explanada: food trucks');
  }
  const brief = planEventZones({ shape, zones });
  assert.ok(brief.zones.length >= zones.length, `${shape}: cada boleto con polígono`);
  const { mapData } = generateEventMap({ shape, zones }, { accent: '#e4572e' });
  for (const z of zones) {
    const secs = mapData.sections.filter((s) => s.slug === z.zone || s.slug.startsWith(`${z.zone}~`));
    assert.ok(secs.length > 0, `${shape}: la zona ${z.zone} está en el mapa`);
    const drawn = secs.reduce((n, s) => n + (s.seats.length || s.capacity || 0), 0);
    if (z.seated) assert.ok(drawn >= z.capacity * 0.85 && drawn <= z.capacity, `${shape}/${z.zone}: ${drawn} de ${z.capacity}`);
    else assert.equal(drawn, z.capacity, `${shape}/${z.zone}: aforo de pie`);
    assert.ok(secs.every((s) => /^#[0-9a-f]{6}$/i.test(s.color)));
  }
  const top = zones.reduce((a, b) => ((a.priceRank ?? 9) <= (b.priceRank ?? 9) ? a : b));
  assert.equal(mapData.sections.find((s) => s.slug === top.zone).color.toLowerCase(), '#e4572e');
  // Vista previa en SVG para revisar a ojo.
  const v = mapData.viewport;
  const st = mapData.venue.stage;
  const body = mapData.sections
    .map((s) =>
      s.seats.length
        ? s.seats.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${s.color}"/>`).join('')
        : `<polygon points="${s.shape.points.map((p) => p.join(',')).join(' ')}" fill="${s.color}" fill-opacity=".55"/>`,
    )
    .join('');
  fs.writeFileSync(
    path.join(out, `evento-${shape}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v.minX} ${v.minY} ${v.width} ${v.height}" style="background:#0a0b0d"><rect x="${st.x}" y="${st.y}" width="${st.width}" height="${st.depth}" fill="#ccc"/>${body}</svg>`,
  );
  console.log(`${shape}: ${mapData.sections.length} secciones, ${mapData.sections.reduce((n, s) => n + s.seats.length, 0)} butacas`);
}
console.log('EVENT_ZONE_PLAN_OK');
