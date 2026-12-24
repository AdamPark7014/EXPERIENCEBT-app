const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { describe, it } = require('node:test');
const { AUTO_SCENES, anchoDelBanco, autoThemeTokens, bancoPara, contrastRatio } = require('../dist');

const ids = (scene, texto) => bancoPara(scene, texto).map((x) => x.id);

describe('banco de fotos: ninguna contradice el evento', () => {
  it('voleibol: gradas, luces y público; nunca futbol ni pista de atletismo', () => {
    const v = ids('deporte', 'Copa Barrios de Voleibol. Torneo de barrios en dos canchas');
    assert.deepEqual(v, ['publico-2', 'publico-1', 'publico-3']);
  });
  it('basquetbol, box, lucha y futbol americano tampoco llevan futbol', () => {
    for (const t of ['Final de basquetbol', 'Noche de box', 'Lucha libre AAA', 'Tazón de futbol americano']) {
      assert.ok(!ids('deporte', t).some((x) => x.startsWith('deporte-')), t);
    }
  });
  it('futbol lleva las de futbol y una carrera la de corredores', () => {
    assert.deepEqual(ids('deporte', 'Torneo de fútbol 7'), ['deporte-1', 'deporte-3', 'deporte-4']);
    assert.equal(ids('deporte', 'Carrera 10K Puebla')[0], 'deporte-2');
  });
  it('una obra no lleva ballet; un ballet sí', () => {
    assert.ok(!ids('teatro', 'La casa de los ecos, obra de teatro original').some((x) => ['teatro-3', 'teatro-4'].includes(x)));
    assert.ok(ids('teatro', 'El Cascanueces, ballet').includes('teatro-3'));
  });
  it('un show de magia no lleva carpas de circo; uno de payasos sí', () => {
    assert.ok(!ids('circo', 'Gran show de magia').some((x) => x.startsWith('circo-')));
    assert.equal(ids('circo', 'Show de Payasos Chispitas').length, 8);
  });
  it('una sinfónica no lleva público de rock', () => {
    const s = ids('concierto', 'Orquesta Sinfónica de Puebla');
    assert.ok(s.includes('gala-4') && !s.some((x) => x.startsWith('concierto-')));
  });
  for (const scene of AUTO_SCENES) {
    it(`${scene}: siempre hay al menos dos, sin repetir y con su archivo`, () => {
      for (const t of ['', 'Evento']) {
        const v = ids(scene, t);
        assert.ok(v.length >= 2, `${v}`);
        assert.equal(new Set(v).size, v.length);
        for (const id of v) {
          assert.ok(existsSync(join(__dirname, '../../../apps/web/public/auto-banco', `${id}.webp`)), id);
          assert.ok(anchoDelBanco(id) >= 1280);
        }
      }
    });
  }
});

// Mezcla sRGB como `color-mix(in srgb, a p%, b)` de la hoja de estilos.
const mezcla = (a, p, b) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('');

describe('contraste calculado con cualquier color de marca', () => {
  const N = ['00', '55', 'aa', 'ff'];
  const colores = [...N.flatMap((r) => N.flatMap((g) => N.map((b) => `#${r}${g}${b}`))), '#b8c200', '#f5e663', '#d9a441', '#c0c0c0', '#0a0a0a'];
  for (const surface of ['claro', 'oscuro']) {
    it(`${surface}: ${colores.length ** 2} pares de colores claros y oscuros se leen`, () => {
      const malos = new Set();
      for (const primary of colores) {
        for (const accent of colores) {
          const t = autoThemeTokens({ primary, secondary: accent, accent }, surface);
          const v = (k) => t[`--auto-${k}`];
          const barra = mezcla(v('deep'), 0.88, '#ffffff');
          const aviso = mezcla(v('action'), 0.1, v('bg'));
          const pares = {
            'texto/fondo': [v('ink'), v('bg')], 'texto/suave': [v('ink'), v('soft')],
            'secundario/fondo': [v('muted'), v('bg')], 'secundario/suave': [v('muted'), v('soft')],
            'tarjeta fuerte': [v('deep-ink'), v('deep')], 'dato sobre la foto': [mezcla(v('deep-ink'), 0.86, v('deep')), v('deep')],
            'botón': [v('on-action'), v('action')], 'botón al tocar': [v('on-action'), v('action-hover')],
            'acento/fondo': [v('accent-ink'), v('bg')], 'acento/suave': [v('accent-ink'), v('soft')],
            'adorno/fuerte': [v('pop-ink'), v('deep')], 'barra de compra': [v('deep-ink'), barra], 'aviso': [v('ink'), aviso],
          };
          for (const [n, [a, b]] of Object.entries(pares)) if (contrastRatio(a, b) < 4.5) malos.add(`${n} ${primary}/${accent} ${contrastRatio(a, b).toFixed(2)}`);
        }
      }
      assert.deepEqual([...malos].slice(0, 12), [], `${malos.size} combinaciones`);
    });
  }
});
