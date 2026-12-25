import assert from 'node:assert/strict';
import { test } from 'node:test';
// Ruta con .ts para que Node la cargue sin compilar; en variable para que tsc no la marque.
const ruta = './boletos-eventos.ts';
const { separarEventos } = (await import(ruta)) as typeof import('./boletos-eventos');

const now = Date.parse('2027-01-01T00:00:00Z');
const f = (id: string, title: string, startsAt: string) => ({ id, slug: id, title, startsAt });

test('las fechas de otra obra no se ofrecen como horarios de esta', () => {
  const filas = [
    f('a', 'Casa de Muñecas', '2027-02-01T00:00:00Z'),
    f('b', 'Show de prueba', '2027-02-02T00:00:00Z'),
    f('c', 'casa de muñecas ', '2027-02-03T00:00:00Z'),
    f('d', 'Show de prueba', '2027-02-04T00:00:00Z'),
  ];
  const r = separarEventos(filas[0], filas, now);
  assert.deepEqual(r.fechas.map((e) => e.id), ['a', 'c']);
  assert.deepEqual(r.otros.map((e) => e.id), ['b']);
});

test('lo que ya pasó no se ofrece', () => {
  const filas = [f('a', 'Obra', '2027-02-01T00:00:00Z'), f('b', 'Otra', '2026-12-01T00:00:00Z'), f('c', 'Obra', '2026-12-02T00:00:00Z')];
  const r = separarEventos(filas[0], filas, now);
  assert.deepEqual([r.fechas.length, r.otros.length], [1, 0]);
});
