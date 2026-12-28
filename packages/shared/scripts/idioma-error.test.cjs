const test = require('node:test');
const assert = require('node:assert');
const { mensajeEnIngles } = require('../dist/index.js');

test('reconoce los mensajes del API en inglés', () => {
  for (const m of ['Rate limit exceeded', 'No payment found', 'Hold session mismatch', 'Order blocked by fraud prevention', 'Tenant context unavailable'])
    assert.equal(mensajeEnIngles(m), true, m);
});

test('deja pasar los que ya están en español, aunque lleven un nombre en inglés', () => {
  for (const m of ['Boleto no encontrado', 'QR mal formado', 'El boleto de The Weeknd ya se usó', 'Este evento no se vende en taquilla'])
    assert.equal(mensajeEnIngles(m), false, m);
});
