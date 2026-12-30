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
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

const llave = (segundos, quien = 'x') =>
  `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + segundos, quien })).toString('base64url')}.f`;
const responde = (status, cuerpo) => new Response(JSON.stringify(cuerpo), { status });
const user = { id: 'u1', email: 'ana@x.mx', firstName: 'Ana', lastName: '', role: 'CUSTOMER' };

let sesion;
let pedidos;
let servidor;

beforeEach(() => {
  global.window = { ...global, location: { hostname: 'localhost' } };
  global.localStorage = almacen();
  global.sessionStorage = almacen();
  global.document = { cookie: 'otra=1; boletera_csrf=prueba' };
  pedidos = [];
  global.fetch = async (url, init) => {
    const ruta = String(url).split('/api/v1')[1];
    pedidos.push(ruta);
    return servidor(ruta, new Headers(init.headers));
  };
  const auth = carga('auth.ts');
  sesion = carga('sesion.ts', { './api': carga('api.ts'), './auth': auth });
});
afterEach(() => {
  delete global.window;
  delete global.document;
});

it('con la llave vencida renueva antes de pedir, una sola vez aunque pidan tres a la vez', async () => {
  localStorage.setItem('ebt_token', llave(-60));
  const nueva = llave(900, 'nueva');
  servidor = (ruta, h) =>
    ruta === '/auth/refresh'
      ? responde(h.get('x-csrf-token') === 'prueba' ? 200 : 403, { accessToken: nueva, user })
      : responde(h.get('authorization') === `Bearer ${nueva}` ? 200 : 401, { ok: 1 });
  await Promise.all([sesion.apiCuenta('/a'), sesion.apiCuenta('/b'), sesion.apiCuenta('/c')]);
  expect(pedidos).toEqual(['/auth/refresh', '/a', '/b', '/c']);
  expect(localStorage.getItem('ebt_token')).toBe(nueva);
});

it('si la sesión terminó de verdad, avisa con 401', async () => {
  localStorage.setItem('ebt_token', llave(-60));
  servidor = () => responde(401, { message: 'Tu sesión terminó.' });
  await expect(sesion.apiCuenta('/a')).rejects.toMatchObject({ status: 401 });
});

it('si el servidor falla al renovar, no saca a nadie de su cuenta', async () => {
  localStorage.setItem('ebt_token', llave(-60));
  servidor = (ruta) => (ruta === '/auth/refresh' ? responde(502, {}) : responde(401, {}));
  await expect(sesion.apiCuenta('/a')).rejects.toMatchObject({ status: 0 });
  expect(localStorage.getItem('ebt_token')).toBeTruthy();
});

it('sin cuenta compra como visitante, sin preguntar nada', async () => {
  servidor = () => responde(500, {});
  expect(await sesion.llaveDeCuenta()).toEqual({});
  expect(pedidos).toEqual([]);
});

it('cerrar sesión la cierra también en el servidor', () => {
  localStorage.setItem('ebt_token', llave(900));
  servidor = () => responde(200, {});
  sesion.cierraSesion();
  expect(pedidos).toEqual(['/auth/logout']);
  expect(localStorage.getItem('ebt_token')).toBeNull();
});
