const test = require('node:test');
const assert = require('node:assert/strict');
const { PRODUCTOS, esInterna, esExternaSegura, normalizarDireccion } = require('../src/productos');
const { limpiar, leerRed } = require('../src/ajustes');
const { taquilla, administracion } = PRODUCTOS;

test('cada aplicación solo abre sus propias páginas', () => {
  assert.ok(esInterna(taquilla, 'https://taquilla.experiencebt.com.mx/venta?x=1'));
  assert.ok(esInterna(taquilla, 'https://taquilla.feriapuebla.experiencebt.com.mx/'));
  assert.ok(esInterna(administracion, 'https://admin.experiencebt.com.mx/login'));
  assert.ok(esInterna(administracion, 'https://manager.feriapuebla.experiencebt.com.mx/'));
  for (const url of [
    'https://admin.experiencebt.com.mx/', 'http://taquilla.experiencebt.com.mx/', 'https://feriapuebla.experiencebt.com.mx/',
    'https://taquilla.experiencebt.com.mx.otro.com/', 'https://taquilla.experiencebt.com.mx@otro.com/', 'file:///C:/x', 'no es url',
  ]) assert.equal(esInterna(taquilla, url), false, url);
});

test('hacia afuera solo salen enlaces web, correo y teléfono', () => {
  assert.ok(esExternaSegura('https://feriapuebla.experiencebt.com.mx'));
  assert.ok(esExternaSegura('tel:+522220000000'));
  for (const url of ['file:///C:/Windows/System32/calc.exe', 'ms-settings:', 'javascript:alert(1)', '']) assert.equal(esExternaSegura(url), false);
});

test('la dirección del panel se acepta corta o completa', () => {
  assert.equal(normalizarDireccion(administracion, ''), administracion.inicio);
  assert.equal(normalizarDireccion(administracion, ' Admin.FeriaPuebla '), 'https://admin.feriapuebla.experiencebt.com.mx/');
  assert.equal(normalizarDireccion(administracion, 'https://manager.demo.experiencebt.com.mx/events'), 'https://manager.demo.experiencebt.com.mx/');
  assert.equal(normalizarDireccion(administracion, 'google.com'), null);
  assert.equal(normalizarDireccion(administracion, 'taquilla'), null);
});

test('dirección de la impresora de red', () => {
  assert.deepEqual(leerRed('192.168.1.50'), { host: '192.168.1.50', puerto: 9100 });
  assert.deepEqual(leerRed('epson-caja:9101'), { host: 'epson-caja', puerto: 9101 });
  for (const v of ['', '192.168.1', '192.168.1.300', '10.0.0.1:99999', 'http://x', 'a b']) assert.equal(leerRed(v), null, v);
});

test('un archivo de ajustes dañado vuelve a los valores iniciales', () => {
  const a = limpiar({ termica: { modo: 'x' }, ventana: { x: 'a' }, etiquetas: 4 });
  assert.equal(a.termica.modo, 'auto');
  assert.equal(a.ventana, null);
  assert.equal(a.etiquetas, '');
  assert.equal(limpiar(null).maximizada, true);
});
