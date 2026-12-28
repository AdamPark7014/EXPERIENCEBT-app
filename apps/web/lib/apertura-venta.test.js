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

const { aperturaDeVenta } = cargar('format.ts');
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
