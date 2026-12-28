const fs = require('fs');
const path = require('path');
const ts = require('typescript');

/** Se compila aquí mismo: jest no trae transformador de TypeScript en este paquete. */
function cargar(archivo) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, archivo), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const modulo = { exports: {} };
  const pide = (ruta) => (ruta.startsWith('./') ? cargar(`${ruta.slice(2)}.ts`) : require(ruta));
  new Function('module', 'exports', 'require', outputText)(modulo, modulo.exports, pide);
  return modulo.exports;
}

const { boletosPorEnviar, enlaceDeOrden, estadoDelEnvio } = cargar('cuenta.ts');
const ahora = Date.parse('2026-12-28T06:00:00Z');
const boleto = (id, extra) => ({ id, code: id, status: 'SOLD', section: 'General', ...extra });
const orden = (tickets, extra) => ({ status: 'COMPLETED', event: { title: 'Noche' }, items: [{ tickets }], ...extra });

describe('boletos por enviar', () => {
  it('numera los iguales y deja el lugar en los que tienen asiento', () => {
    const lista = boletosPorEnviar([orden([boleto('a'), boleto('b'), boleto('c', { row: 'A', seatNumber: '7' })])], [], ahora);
    expect(lista.map((b) => b.etiqueta)).toEqual([
      'Noche · General · boleto 1 de 2',
      'Noche · General · boleto 2 de 2',
      'Noche · General · Fila A · Asiento 7',
    ]);
  });

  it('no ofrece los usados, los que van en camino ni los de eventos que no dejan', () => {
    const enviados = [
      { status: 'PENDING', expiresAt: '2026-12-30T00:00:00Z', ticket: { id: 'a' } },
      { status: 'PENDING', expiresAt: '2026-12-27T00:00:00Z', ticket: { id: 'b' } },
    ];
    const ordenes = [
      orden([boleto('a'), boleto('b'), boleto('u', { status: 'USED' })]),
      orden([boleto('x')], { event: { title: 'Feria', transferable: false } }),
      orden([boleto('y')], { status: 'REFUNDED' }),
    ];
    expect(boletosPorEnviar(ordenes, enviados, ahora).map((b) => b.id)).toEqual(['b']);
    expect(estadoDelEnvio(enviados[1], ahora)).toBe('EXPIRED');
  });
});

describe('enlace de una compra', () => {
  const o = { publicId: 'abc-12345', host: 'noche.experiencebt.com.mx', capabilityToken: 'llave-de-prueba' };
  it('en su tienda abre directo; en otra va a la suya con su llave', () => {
    expect(enlaceDeOrden(o, 'noche.experiencebt.com.mx')).toBe('/orders/abc-12345');
    expect(enlaceDeOrden(o, 'feriapuebla.experiencebt.com.mx')).toBe('https://noche.experiencebt.com.mx/orders/abc-12345?token=llave-de-prueba');
  });
  it('en local no manda a producción', () => {
    expect(enlaceDeOrden(o, 'localhost:3000')).toBe('/orders/abc-12345');
  });
});
