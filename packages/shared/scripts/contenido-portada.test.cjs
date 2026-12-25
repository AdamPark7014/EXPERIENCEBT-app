const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../dist');

const page = (info, extra = {}) => ({ hero: { intro: 'Concierto al aire libre con bandas mexicanas y zona VIP.' }, sections: [], pending: [], sources: [], info: { ...S.EMPTY_PAGE_INFO, ...info }, ...extra });

describe('contenido de la portada (25-12-2026)', () => {
  it('ningún párrafo sale en la portada y en «El evento»', () => {
    const about = ['Uno cuenta la historia del grupo.', 'Dos habla del escenario grande.', 'Tres dice qué se come.'];
    const vieja = S.repartirHistoria(page({ about }), true);
    // La portada abre con la entradilla y la ruta no pierde ningún párrafo.
    assert.equal(vieja.portada.length, 1);
    assert.deepEqual(vieja.ruta, about);
    assert.deepEqual(S.repartirHistoria(page({ about: about.slice(0, 2) }), false), { portada: [], ruta: about.slice(0, 2) });
    const nueva = S.repartirHistoria(page({ about, story: ['Propio de la portada.'] }), false);
    assert.deepEqual(nueva, { portada: ['Propio de la portada.'], ruta: about });
  });
  it('la entradilla no se repite si el párrafo ya la dice', () => {
    const r = S.repartirHistoria(page({ story: ['Es un concierto al aire libre con bandas mexicanas, zona VIP y comida.'] }), true);
    assert.equal(r.portada.length, 1);
  });
  it('los avisos suben a la portada solo si a la ruta le quedan cuatro', () => {
    const r5 = S.repartirReglas(['Regla a', 'Regla b', 'Regla c', 'Regla d', 'Regla e']);
    assert.deepEqual([r5.portada.length, r5.ruta.length], [1, 4]);
    assert.equal(S.repartirReglas(['a', 'b', 'c', 'd']).portada.length, 0);
  });
  it('una función que cruza la medianoche es un solo día y la página no dice que dura dos', () => {
    assert.deepEqual(S.eventDays('2027-09-18T02:00:00.000Z', '2027-09-18T08:00:00.000Z'), ['2027-09-17']);
    // De 10 p. m. a 8 a. m.
    assert.deepEqual(S.eventDays('2027-09-18T04:00:00.000Z', '2027-09-18T14:00:00.000Z'), ['2027-09-17']);
    // Sábado 9 a. m. a domingo 7 p. m.: dos días.
    assert.equal(S.eventDays('2027-06-12T15:00:00.000Z', '2027-06-14T01:00:00.000Z').length, 2);
    // Matiné y noche el mismo día, hasta la 1 a. m.
    assert.equal(S.eventDays('2027-06-12T17:00:00.000Z', '2027-06-13T07:00:00.000Z').length, 1);
    const p = page({
      about: ['Son dos días de concierto. Hay comida.', 'Compra dos días antes.'],
      stats: [{ value: '2', label: 'días de concierto' }, { value: '3', label: 'zonas' }],
      faq: [{ q: '¿Cuántos días dura?', a: 'Son dos días de concierto.' }, { q: '¿Hay comida?', a: 'Sí.' }],
    });
    const una = S.sinDiasDeMas(p, 1);
    assert.deepEqual(una.info.about, ['Hay comida.', 'Compra dos días antes.']);
    assert.deepEqual([una.info.stats.length, una.info.faq.length], [1, 1]);
    assert.equal(S.sinDiasDeMas(p, 2), p);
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
