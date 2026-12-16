const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseCompList, compDisplayName } = require('../dist/comp-list.js');

describe('parseCompList', () => {
  it('lee renglones de Excel, WhatsApp y correo en cualquier orden', () => {
    const r = parseCompList([
      'Nombre\tCorreo\tBoletos',
      'Ana López\tana@feria.mx\t2',
      'luis@prensa.com, Luis Aguilar, 4 boletos',
      'Marta <MARTA@Radio.mx>',
    ].join('\n'));
    assert.equal(r.errors.length, 0);
    assert.deepEqual(r.recipients.map((x) => [x.name, x.email, x.quantity]), [
      ['Ana López', 'ana@feria.mx', 2],
      ['Luis Aguilar', 'luis@prensa.com', 4],
      ['Marta', 'marta@radio.mx', 1],
    ]);
    assert.equal(r.totalTickets, 7);
  });

  it('marca el renglón sin correo o con cantidad fuera de rango', () => {
    const r = parseCompList('ana@feria.mx\nPedro sin correo\nlu@x.com, 50');
    assert.deepEqual(r.errors.map((e) => e.line), [2, 3]);
    assert.equal(r.recipients.length, 1);
  });

  it('el mismo correo dos veces suma boletos', () => {
    const r = parseCompList('ana@feria.mx, 2\nAna, ana@feria.mx, 1');
    assert.equal(r.recipients.length, 1);
    assert.equal(r.recipients[0].quantity, 3);
    assert.equal(r.recipients[0].name, 'Ana');
  });

  it('usa la parte del correo como nombre si no hay', () => {
    assert.equal(compDisplayName({ name: '', email: 'prensa.puebla@x.com' }), 'prensa.puebla');
  });
});
