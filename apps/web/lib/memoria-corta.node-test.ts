/** node --test apps/web/lib/memoria-corta.node-test.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const ruta = './memoria-corta.ts';
const { memoriaCorta } = (await import(ruta)) as typeof import('./memoria-corta');

function armar() {
  let t = 0;
  let consultas = 0;
  let falla = false;
  const leer = memoriaCorta<number>({ frescoMs: 5, respaldoMs: 100, maximo: 2, ahora: () => t });
  const cargar = async () => {
    consultas += 1;
    if (falla) throw new Error('429');
    return consultas;
  };
  return {
    pedir: (k = 'a') => leer(k, cargar),
    avanza: (ms: number) => void (t += ms),
    falla: (v: boolean) => void (falla = v),
    get consultas() { return consultas; },
  };
}

test('las visitas simultáneas comparten una consulta', async () => {
  const m = armar();
  await Promise.all([m.pedir(), m.pedir(), m.pedir()]);
  await m.pedir();
  assert.equal(m.consultas, 1);
});

test('pasado el plazo vuelve a consultar', async () => {
  const m = armar();
  await m.pedir();
  m.avanza(6);
  assert.equal(await m.pedir(), 2);
});

test('si la API falla sirve lo último bueno, sin insistir en cada visita', async () => {
  const m = armar();
  await m.pedir();
  m.avanza(6);
  m.falla(true);
  assert.equal(await m.pedir(), 1);
  assert.equal(await m.pedir(), 1);
  assert.equal(m.consultas, 2);
  m.falla(false);
  m.avanza(6);
  assert.equal(await m.pedir(), 3);
});

test('sin nada guardado, o ya muy viejo, el fallo se avisa', async () => {
  const m = armar();
  m.falla(true);
  await assert.rejects(m.pedir());
  m.falla(false);
  await m.pedir();
  m.falla(true);
  m.avanza(101);
  await assert.rejects(m.pedir());
});

test('la memoria tiene tope', async () => {
  const m = armar();
  await m.pedir('a');
  await m.pedir('b');
  await m.pedir('c');
  await m.pedir('a');
  assert.equal(m.consultas, 4);
});
