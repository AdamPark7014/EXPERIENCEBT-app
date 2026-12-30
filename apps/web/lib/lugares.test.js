const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

const js = ts.transpileModule(readFileSync(join(__dirname, 'lugares.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const m = { exports: {} };
new Function('module', 'exports', js)(m, m.exports);
const { leeLugares, aplicaCambios, perdidos, avisoPerdidos } = m.exports;

describe('lugares libres', () => {
  const base = leeLugares({ tickets: [{ seatId: 'a', status: 'AVAILABLE' }, { seatId: 'b', status: 'HELD' }, { seatId: 'c', status: 'REFUNDED' }, { status: 'AVAILABLE' }] });

  it('libre es solo lo disponible; lo demás está ocupado', () => {
    expect(base).toEqual({ a: 'available', b: 'held', c: 'sold' });
  });

  it('aplica solo lo que cambió y, si nada cambió, no obliga a repintar', () => {
    expect(aplicaCambios(base, [['a', 'HELD'], ['b', 'AVAILABLE'], ['a', 'SOLD']])).toEqual({ a: 'sold', b: 'available', c: 'sold' });
    expect(base.a).toBe('available');
    expect(aplicaCambios(base, [['a', 'AVAILABLE'], ['c', 'USED']])).toBe(base);
  });

  it('dice qué elegidos se perdieron, y sin inventario no quita ninguno', () => {
    expect(perdidos(['a', 'b', 'x'], base)).toEqual(['b', 'x']);
    expect(perdidos(['a', 'b'], null)).toEqual([]);
    expect(avisoPerdidos(['A-9'])).toContain('El asiento A-9 ya lo tomó');
    expect(avisoPerdidos(['A-9', 'B-1'])).toContain('Los asientos A-9, B-1');
  });
});
