const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

/** Módulos de `lib` en TypeScript: jest aquí no tiene transformador. */
function carga(nombre, dobles = {}) {
  const js = ts.transpileModule(readFileSync(join(__dirname, nombre), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', js)(modulo, modulo.exports, (id) => dobles[id] ?? (id === './copia-corta' ? carga('copia-corta.ts') : require(id)));
  return modulo.exports;
}

function almacen() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}

beforeEach(() => {
  global.window = { ...global, location: { hostname: 'localhost', search: '' }, setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a), dispatchEvent: jest.fn() };
  global.localStorage = almacen();
  global.sessionStorage = almacen();
});
afterEach(() => {
  jest.useRealTimers();
  delete global.window;
});

/** Una red que nunca contesta, pero que sí respeta la cancelación. */
const colgada = (_, { signal }) =>
  new Promise((_ok, no) => signal.addEventListener('abort', () => no(new DOMException('Aborted', 'AbortError'))));

describe('la red no contesta', () => {
  it('la petición termina con un mensaje claro, también para la fila virtual', async () => {
    jest.useFakeTimers();
    const { api, TARDA } = carga('api.ts');
    const { avisaFila } = carga('queue.ts');
    global.fetch = colgada;
    const p = api('/x', { espera: 1000 }).catch((e) => e);
    await jest.advanceTimersByTimeAsync(1001);
    const e = await p;
    expect(e.message).toBe(TARDA);
    // El error de cancelación trae `code: 20`, un número: tronaba aquí y el botón se quedaba en «Reservando…».
    expect(() => avisaFila('e1', e)).not.toThrow();
  });

  it('un apartado que llega tarde se suelta', async () => {
    jest.useFakeTimers();
    const api = carga('api.ts');
    const releaseHoldIds = jest.fn();
    const { aparta } = carga('apartar.ts', { './api': api, './cart-store': { releaseHoldIds } });
    let contesta;
    global.fetch = () => new Promise((ok) => (contesta = ok));
    const p = aparta('/inventory/holds', { method: 'POST' }).catch((e) => e);
    await jest.advanceTimersByTimeAsync(20_001);
    expect((await p).message).toBe(api.TARDA);
    contesta(new Response('{"holds":[{"id":"h1"}],"expiresInSeconds":900}'));
    await jest.advanceTimersByTimeAsync(1);
    expect(releaseHoldIds).toHaveBeenCalledWith(['h1']);
  });
});

it('el apartado dura lo que dice el servidor aunque el teléfono traiga mal la hora', async () => {
  const api = carga('api.ts');
  const { aparta } = carga('apartar.ts', { './api': api, './cart-store': {} });
  global.fetch = async () => new Response('{"holds":[],"expiresAt":"2020-01-01T00:00:00Z","expiresInSeconds":900}');
  const d = await aparta('/inventory/holds', { method: 'POST' });
  expect(Math.abs(Date.parse(d.expiresAt) - Date.now() - 900_000)).toBeLessThan(2000);
});

it('unos apartados que ya son de una orden no se vuelven a cobrar', () => {
  const { recordarPago, yaEnUnaOrden } = carga('pago-pendiente.ts');
  recordarPago('7f1c1b9e-0000-4000-8000-000000000001', 'e1', ['h1', 'h2']);
  expect(yaEnUnaOrden(['h2'])).toBe(true);
  expect(yaEnUnaOrden(['h3'])).toBe(false);
});

it('de dónde llegó: gana el último enlace y navegar sin él no lo borra', () => {
  const { anotaOrigen, origenDeUrl, origenGuardado } = carga('origen.ts');
  expect(origenGuardado()).toBeUndefined();
  for (const [busqueda, espera] of [
    ['?de=Instagram', 'instagram'],
    ['?zona=VIP', 'instagram'],
    ['?utm_source=volante-1', 'volante-1'],
  ]) {
    global.window.location.search = busqueda;
    anotaOrigen();
    expect(origenGuardado()).toBe(espera);
  }
  expect(origenDeUrl('?de=Facebook%20Ads')).toBe('facebook-ads');
  expect(origenDeUrl('?de=%C2%BF%3F')).toBeNull();
});
