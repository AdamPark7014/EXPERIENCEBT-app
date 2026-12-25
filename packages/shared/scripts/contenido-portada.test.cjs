const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../dist');

const page = (info, extra = {}) => ({ hero: { intro: 'Concierto al aire libre con bandas mexicanas y zona VIP.' }, sections: [], pending: [], sources: [], info: { ...S.EMPTY_PAGE_INFO, ...info }, ...extra });

describe('contenido de la portada (25-12-2026)', () => {
  it('ningún párrafo sale en la portada y en «El evento»', () => {
    const about = ['Uno cuenta la historia del grupo.', 'Dos habla del escenario grande.', 'Tres dice qué se come.'];
    const vieja = S.repartirHistoria(page({ about }), true);
    assert.equal(vieja.portada.length, 2);
    assert.deepEqual(vieja.ruta, about.slice(1));
    // Con dos párrafos la ruta los conserva.
    assert.deepEqual(S.repartirHistoria(page({ about: about.slice(0, 2) }), false), { portada: [], ruta: about.slice(0, 2) });
    const nueva = S.repartirHistoria(page({ about, story: ['Propio de la portada.'] }), false);
    assert.deepEqual(nueva, { portada: ['Propio de la portada.'], ruta: about });
  });
  it('la entradilla no se repite si el párrafo ya la dice', () => {
    const r = S.repartirHistoria(page({ story: ['Es un concierto al aire libre con bandas mexicanas, zona VIP y comida.'] }), true);
    assert.equal(r.portada.length, 1);
  });
  it('los avisos suben a la portada solo si a la ruta le quedan tres', () => {
    const r5 = S.repartirReglas(['Regla a', 'Regla b', 'Regla c', 'Regla d', 'Regla e']);
    assert.deepEqual([r5.portada.length, r5.ruta.length], [2, 3]);
    assert.equal(S.repartirReglas(['a', 'b', 'c']).portada.length, 0);
  });
  it('lo que nadie dio va a pendientes, una vez, y lo que sí se sabe no', () => {
    const facts = { offers: [{ name: 'General', available: true, description: null }, { name: 'VIP', available: true, description: 'Barra propia' }] };
    const f = S.datosQueFaltan(page({}), facts, '');
    assert.ok(f.some((x) => /cuánto dura/.test(x)) && f.some((x) => /estacionamiento/.test(x)) && f.some((x) => /edad/.test(x)));
    assert.ok(f.some((x) => /«General»/.test(x) && !/«VIP»/.test(x)));
    const g = S.datosQueFaltan(page({ host: 'Compañía Nube' }, { pending: ['Confirmar estacionamiento'] }), facts, 'Dura 90 minutos, para mayores de 5 años.');
    assert.ok(!g.some((x) => /dura|edad|estacionamiento|presenta/.test(x)));
  });
});
