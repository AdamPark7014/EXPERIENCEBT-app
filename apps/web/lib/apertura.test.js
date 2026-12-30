const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

function carga(nombre) {
  const js = ts.transpileModule(readFileSync(join(__dirname, nombre), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  new Function('module', 'exports', js)(m, m.exports);
  return m.exports;
}

describe('lecturas compartidas del servidor', () => {
  const HORA = Date.parse('2027-01-15T16:00:00Z');
  beforeEach(() => jest.useFakeTimers({ now: HORA - 1_000 }));
  afterEach(() => jest.useRealTimers());

  it('mil visitas a la vez son una consulta, y nadie comparte el mismo objeto', async () => {
    const { copiaCorta } = carga('copia-corta.ts');
    const pide = jest.fn(async () => ({ offers: [1] }));
    const r = await Promise.all(Array.from({ length: 1000 }, () => copiaCorta('feria /x', pide)));
    expect(pide).toHaveBeenCalledTimes(1);
    r[0].offers.push(2);
    expect(r[1].offers).toEqual([1]);
    await copiaCorta('otra-tienda /x', pide);
    expect(pide).toHaveBeenCalledTimes(2);
  });

  it('a la hora en que abre la venta la copia de «cerrada» deja de servir', async () => {
    const { copiaCorta } = carga('copia-corta.ts');
    const pide = jest.fn(async () => ({ sale: { canPurchase: false, nextChangeAt: new Date(HORA).toISOString() } }));
    await copiaCorta('k', pide);
    jest.setSystemTime(HORA - 1);
    await copiaCorta('k', pide);
    expect(pide).toHaveBeenCalledTimes(1);
    jest.setSystemTime(HORA);
    await copiaCorta('k', pide);
    expect(pide).toHaveBeenCalledTimes(2);
  });

  it('un error no se reparte a los siguientes', async () => {
    const { copiaCorta } = carga('copia-corta.ts');
    const pide = jest.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue({ ok: 1 });
    await expect(copiaCorta('k', pide)).rejects.toThrow('503');
    await expect(copiaCorta('k', pide)).resolves.toEqual({ ok: 1 });
  });
});

describe('fila virtual en el teléfono', () => {
  let guardado;
  beforeEach(() => {
    guardado = new Map();
    const localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v), removeItem: (k) => guardado.delete(k) };
    global.window = { localStorage };
  });
  afterEach(() => {
    delete global.window;
    jest.restoreAllMocks();
  });

  it('el lugar sobrevive a que se cierre la pestaña, pero no a otro día', () => {
    carga('queue.ts').writeQueue('e', { ticket: 't1', pass: 'p1' });
    const otraPestana = carga('queue.ts');
    expect(otraPestana.queueHeaders('e')).toEqual({ 'x-queue-pass': 'p1' });
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 7 * 3600_000);
    expect(carga('queue.ts').readQueue('e')).toEqual({});
  });

  it('pregunta seguido cuando falta poco y espaciado cuando falta mucho o no hay señal', () => {
    const { esperaEnFila, esperaTrasFallo } = carga('queue.ts');
    expect([10, 100, 3600].map((s) => esperaEnFila(s, 0))).toEqual([4000, 10_000, 30_000]);
    expect([0, 1, 2, 9].map((n) => esperaTrasFallo(n, 0))).toEqual([2000, 4000, 8000, 20_000]);
  });

  it('al abrir toma un solo lugar y, si la fila no contesta, no estorba', async () => {
    const { formaAlAbrir, readQueue } = carga('queue.ts');
    global.fetch = jest.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockImplementation(async () => new Response(JSON.stringify({ state: 'waiting', ticket: 't9', etaSeconds: 40 })));
    await expect(formaAlAbrir('e', '')).resolves.toBe(0);
    await expect(formaAlAbrir('e', '')).resolves.toBe(40);
    await expect(formaAlAbrir('e', '')).resolves.toBe(0);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(readQueue('e').ticket).toBe('t9');
  });
});
