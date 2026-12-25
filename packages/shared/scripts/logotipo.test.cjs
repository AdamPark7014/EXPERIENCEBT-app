const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const s = require('../dist');

const ESCENAS = ['circo', 'feria', 'concierto', 'fiesta', 'teatro', 'gala', 'deporte', 'sabor', 'charla'];
const MARCAS = [
  { primary: '#d3141c', secondary: '#1e40af', accent: '#ffc21a' },
  { primary: '#111111', secondary: '#777777', accent: null },
  { primary: '#ffff00', secondary: '#00ff00', accent: '#00ffff' },
  { primary: '#fafafa', secondary: '#fdf2f8', accent: '#c8f04b' },
];

describe('logotipo del evento', () => {
  it('parte el nombre en renglones parejos, sin lo que sobra ni palabras colgadas', () => {
    assert.deepEqual(s.partirNombre('Gran Show de Payasos Chispitas'), ['Payasos', 'Chispitas']);
    assert.deepEqual(s.partirNombre('Noche de Rock 2027'), ['Noche', 'de Rock']);
    assert.deepEqual(s.partirNombre('La casa de los ecos'), ['La casa', 'de los ecos']);
    for (const n of ['Concierto de Año Nuevo con la Orquesta Sinfónica del Estado', 'Luis', '', '2027', 'Supercalifragilisticoespialidoso Fest'])
      for (const l of s.partirNombre(n)) assert.ok(l.length > 0 && l.length <= s.LARGO_RENGLON, `${n} → ${l}`);
  });

  it('cada tipo de evento tiene tres propuestas distintas, y todas pasan su propia revisión', () => {
    for (const scene of ESCENAS) {
      const nombre = 'Fiesta de Prueba Grande';
      const p = s.propuestasDeLogo({ nombre, scene });
      assert.equal(new Set(p.map((x) => x.simbolo)).size, 3, scene);
      assert.equal(new Set(p.map((x) => x.fondo)).size, 3, scene);
      for (const x of p) assert.deepEqual(s.sanearReceta(x, nombre), x);
    }
  });

  it('el nombre manda sobre el símbolo y no propone el balón de otro deporte', () => {
    assert.equal(s.propuestasDeLogo({ nombre: 'Show de Payasos', scene: 'circo' })[0].simbolo, 'payaso');
    const v = s.propuestasDeLogo({ nombre: 'Copa de Voleibol', scene: 'deporte' }).map((x) => x.simbolo);
    assert.equal(v[0], 'voleibol');
    assert.ok(!v.includes('futbol') && !v.includes('basquetbol'));
    for (const nombre of ['Carrera 10K', 'Lucha Libre', 'Liga de Tenis', 'Copa de Futbol Americano']) {
      const ids = s.propuestasDeLogo({ nombre, scene: 'deporte' }).map((x) => x.simbolo);
      assert.equal(new Set(ids).size, 3, nombre);
      assert.ok(!ids.some((id) => ['voleibol', 'futbol', 'basquetbol'].includes(id)), `${nombre}: ${ids}`);
    }
  });

  it('letras y símbolo se distinguen del fondo con cualquier marca', () => {
    for (const marca of MARCAS)
      for (const scene of ESCENAS)
        for (const surface of ['claro', 'oscuro']) {
          const p = s.papelesDeColor(marca, [], scene, surface);
          for (const f of s.FONDOS_LOGO) {
            const t = s.tintasDeLogo(p, f);
            const donde = `${marca.primary} ${scene} ${surface} ${f}`;
            assert.ok(s.contrastRatio(t.letra, t.fondo) >= 4.5, `letra ${donde}: ${s.contrastRatio(t.letra, t.fondo)}`);
            assert.ok(Math.max(s.contrastRatio(t.b, t.fondo), s.contrastRatio(t.a, t.fondo)) >= 3, `símbolo ${donde}`);
          }
        }
  });

  it('el dibujo sale completo y sin nada que se ejecute', () => {
    const p = s.papelesDeColor(MARCAS[0], [], 'circo');
    for (const id of s.SIMBOLO_IDS) {
      const svg = s.iconoSvg({ simbolo: id, letra: 'festiva', lineas: ['X'], fondo: 'luz' }, p);
      assert.ok(!/\{|\}|NaN|undefined|script|href|\son\w+=/.test(svg), id);
      const una = s.dibujoDeSimbolo(id, s.tintasDeLogo(p, 'papel'), { oscura: '#111111', clara: '#ffffff' });
      assert.deepEqual([...new Set(una.match(/#[0-9a-f]{6}/g))].filter((c) => !['#111111', '#ffffff'].includes(c)), [], id);
    }
  });

  it('una receta vale solo mientras su imagen siga siendo el logo', () => {
    const receta = { simbolo: 'pua', letra: 'urbana', lineas: ['Noche', 'de Rock'], fondo: 'noche' };
    assert.deepEqual(s.recetaVigente({ logotipo: { receta, url: '/a.png' } }, '/a.png'), receta);
    assert.equal(s.recetaVigente({ logotipo: { receta, url: '/a.png' } }, '/suyo.png'), null);
    assert.equal(s.recetaVigente({}, null), null);
  });
});
