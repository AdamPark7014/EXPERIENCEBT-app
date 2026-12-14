const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  eventSaleMode,
  readSeatMap,
  saleZonesFromMap,
  validateEventSeatMap,
  convexHull,
  zoneHref,
} = require('../dist/event-seat-map.js');

function seats(prefix, n, extra = {}) {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i}`, label: String(i), x: (i % 4) * 10, y: Math.floor(i / 4) * 10, ...extra }));
}
const map = {
  sections: [
    { id: 's1', slug: 'vip', name: 'VIP', color: '#aa3355', seats: seats('vip', 8) },
    { id: 's2', slug: 'pista-general', name: 'Pista general', color: '#3355aa', seats: seats('ga', 12, { row: 'GA', metadata: { standing: true } }) },
  ],
};
const offers = [
  { id: 'o1', zone: 'vip', name: 'VIP', basePrice: '1200.00', remainingQuantity: 40 },
  { id: 'o2', zone: 'GENERAL', name: 'Pista general', basePrice: 450, remainingQuantity: 0 },
];

describe('event-seat-map', () => {
  it('sin mapa el evento es de acceso general (Feria)', () => {
    assert.equal(eventSaleMode({ metadata: {}, seatMap: null }), 'general');
    assert.equal(eventSaleMode({ seatMap: { snapshotData: { sections: [] } } }), 'general');
  });
  it('con mapa es «map» salvo que el admin lo apague', () => {
    assert.equal(eventSaleMode({ seatMap: { snapshotData: map } }), 'map');
    assert.equal(eventSaleMode({ metadata: { saleMode: 'general' }, seatMap: { snapshotData: map } }), 'general');
  });
  it('readSeatMap descarta basura', () => {
    assert.equal(readSeatMap(null), null);
    assert.equal(readSeatMap({ sections: [{ slug: '', seats: [] }] }), null);
  });
  it('cada zona lleva a la compra de su boleto', () => {
    const zones = saleZonesFromMap(map, offers);
    assert.equal(zones.length, 2);
    assert.deepEqual(zones.map((z) => z.href), ['/boletos?zona=vip', '/boletos?zona=GENERAL']);
    assert.equal(zones[0].price, 1200);
    assert.equal(zones[0].kind, 'seated');
    assert.equal(zones[1].kind, 'standing');
    assert.equal(zones[1].soldOut, true);
    assert.ok(zones[0].outline.length >= 3);
  });
  it('la validación exige que cada zona tenga un boleto distinto', () => {
    assert.equal(validateEventSeatMap(map, offers).ok, true);
    const bad = validateEventSeatMap(map, [offers[0]]);
    assert.equal(bad.ok, false);
    assert.match(bad.problems[0], /Pista general/);
    const extra = validateEventSeatMap(map, [...offers, { id: 'o3', zone: 'palco', basePrice: 1 }]);
    assert.equal(extra.ok, true);
    assert.equal(extra.warnings.length, 1);
  });
  it('envolvente convexa y liga con caracteres especiales', () => {
    assert.equal(convexHull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]]).length, 4);
    assert.equal(zoneHref('zona a&b'), '/boletos?zona=zona%20a%26b');
  });
  it('zona de pie sin butacas (motor de planos) y anillo en tramos', () => {
    const ringMap = {
      sections: [
        { id: 'a', slug: 'gradas', name: 'Gradas', color: '#111111', seats: seats('g1', 4) },
        { id: 'b', slug: 'gradas~2', name: 'Gradas', color: '#111111', seats: seats('g2', 4) },
        { id: 'c', slug: 'pista', name: 'Pista', color: '#222222', seats: [], capacity: 800, shape: { points: [[0, 0], [100, 0], [100, 50], [0, 50]] } },
      ],
    };
    const off = [
      { id: 'x', zone: 'gradas', name: 'Gradas', basePrice: 300 },
      { id: 'y', zone: 'pista', name: 'Pista', basePrice: 500 },
    ];
    assert.ok(readSeatMap(ringMap));
    const zones = saleZonesFromMap(ringMap, off);
    assert.equal(zones.length, 2);
    assert.equal(zones[0].outlines.length, 2);
    assert.equal(zones[0].drawn, 8);
    assert.equal(zones[1].kind, 'standing');
    assert.equal(zones[1].drawn, 800);
    assert.equal(validateEventSeatMap(ringMap, off).ok, true);
  });
});
