const fs = require('fs');
const path = require('path');
const ts = require('typescript');

/** `lib/format.ts` se compila aquí mismo: jest no trae transformador de TypeScript en este paquete. */
function cargar(archivo) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, archivo), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', outputText)(modulo, modulo.exports, require);
  return modulo.exports;
}

const { aperturaDeVenta, eventoTerminado, fechaDelEvento } = cargar('format.ts');
const hoy = new Date('2026-12-28T06:00:00Z');

describe('cuándo abre la venta', () => {
  it('dice día y hora de México', () => {
    expect(aperturaDeVenta('2027-01-15T16:00:00.000Z', hoy)).toBe('15 de enero, 10\u00a0a.\u00a0m.');
  });

  it('pone el año solo si es otro y falta más de medio año', () => {
    expect(aperturaDeVenta('2027-09-01T16:00:00.000Z', hoy)).toBe('1 de septiembre de 2027, 10\u00a0a.\u00a0m.');
  });

  it('calla si ya abrió o no hay fecha', () => {
    expect(aperturaDeVenta('2026-12-27T16:00:00.000Z', hoy)).toBe('');
    expect(aperturaDeVenta(null, hoy)).toBe('');
  });
});

describe('fecha de un boleto', () => {
  const feria = ['2027-04-22T16:00:00.000Z', '2027-05-10T08:00:00.000Z'];
  const noche = ['2027-09-18T02:00:00.000Z', '2027-09-18T08:00:00.000Z'];

  it('dice el rango si el evento dura varios días y la función si es una sola noche', () => {
    expect(fechaDelEvento(...feria)).toBe('22 abr — 9 may, 2027');
    expect(fechaDelEvento(...noche)).toBe('viernes, 17 de septiembre de 2027 · 8\u00a0p.\u00a0m.');
    expect(fechaDelEvento('2027-05-15T18:00:00Z', '2027-05-17T02:00:00Z')).toBe('15–16 may, 2027');
  });

  it('un boleto de la Feria sigue vigente hasta el último día', () => {
    expect(eventoTerminado(...feria, Date.parse('2027-04-25T18:00:00Z'))).toBe(false);
    expect(eventoTerminado(...feria, Date.parse('2027-05-11T18:00:00Z'))).toBe(true);
    expect(eventoTerminado(...noche, Date.parse('2027-09-19T18:00:00Z'))).toBe(true);
  });
});
