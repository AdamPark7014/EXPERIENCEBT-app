const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { bancoPropio, contrastRatio, conTonos, leerEncuadre, paletaDePixeles, papelesDeColor, tokensDeColor } = require('../dist');

const foto = (...partes) => Uint8Array.from(partes.flatMap(([n, rgb]) => Array.from({ length: n }, () => rgb).flat()));
const canales = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const ESCENAS = ['circo', 'feria', 'concierto', 'fiesta', 'teatro', 'gala', 'deporte', 'sabor', 'charla'];
const MARCAS = [
  { primary: '#d3141c', secondary: '#1e40af', accent: '#ffc21a' },
  { primary: '#111111', secondary: '#777777', accent: null },
  { primary: '#ffff00', secondary: '#00ff00', accent: '#00ffff' },
  { primary: '#fafafa', secondary: '#fdf2f8', accent: '#c8f04b' },
];
// Letra, fondo y contraste mínimo (AA; 3 en los títulos enormes).
const PARES = [
  ['--c-en-luz', '--c-luz', 7],
  ['--c-titulo-luz', '--c-luz', 3],
  ['--c-en-fuerte', '--c-fuerte', 4.5],
  ['--c-tinta', '--c-papel', 7],
  ['--c-tinta', '--c-crema', 7],
  ['--c-tinta-2', '--c-papel', 4.5],
  ['--c-tinta-2', '--c-crema', 4.5],
  ['--c-tenue', '--c-noche', 4.5],
  ['--c-luz', '--c-noche', 4.5],
  ['--c-acento-crema', '--c-crema', 3],
];

describe('paleta sacada de las fotos', () => {
  it('encuentra los tonos vivos, del que más pesa al que menos, y no cuenta el gris', () => {
    const p = paletaDePixeles(foto([600, [40, 40, 42]], [300, [220, 30, 30]], [120, [30, 80, 220]]));
    assert.equal(p.length, 2);
    const [r, , b] = canales(p[0]);
    assert.ok(r > b, p[0]);
  });
  it('una foto en grises o vacía no da tonos', () => {
    assert.deepEqual(paletaDePixeles(foto([500, [90, 90, 90]])), []);
    assert.deepEqual(paletaDePixeles([]), []);
  });
  it('los tonos viajan en la liga de la foto', () => {
    assert.equal(leerEncuadre(conTonos('/api/x.jpg?v=1', ['#ff0000', '#00aa33'])).tonos.length, 2);
    assert.equal(conTonos('/api/x.jpg', []), '/api/x.jpg');
  });
});

describe('papeles de color de la página', () => {
  it('toda combinación de marca, tipo de evento y fondo se lee', () => {
    for (const scene of ESCENAS) {
      for (const surface of ['claro', 'oscuro']) {
        for (const marca of MARCAS) {
          for (const fotos of [[], [['#1030ff', '#ff8a00']], [['#2ad12a']]]) {
            const t = tokensDeColor(papelesDeColor(marca, fotos, scene, surface), surface);
            const caso = `${scene} ${surface} ${marca.primary} ${fotos}`;
            for (const [a, b, min] of PARES) assert.ok(contrastRatio(t[a], t[b]) >= min, `${caso}: ${a} sobre ${b} = ${contrastRatio(t[a], t[b]).toFixed(2)}`);
            for (const b of ['--c-bloque', '--c-bloque-2', '--c-bloque-3', '--c-noche']) assert.ok(contrastRatio('#ffffff', t[b]) >= 4.5, `${caso}: blanco sobre ${b}`);
          }
        }
      }
    }
  });
  it('la marca del cliente manda en el botón', () => {
    const [r, g, b] = canales(papelesDeColor(MARCAS[0], [], 'circo', 'claro').fuerte);
    assert.ok(r > 150 && g < 60 && b < 60, `${r} ${g} ${b}`);
  });
});

describe('banco para completar la portada', () => {
  it('nunca trae público ante una pantalla vacía ni fotos que no dicen nada', () => {
    for (const scene of ESCENAS) {
      const ids = bancoPropio(scene, '').map((f) => f.id);
      for (const malo of ['publico-1', 'publico-3', 'publico-4', 'escena-9', 'neutro-4', 'charla-1']) assert.ok(!ids.includes(malo), `${scene}: ${malo}`);
    }
  });
});

describe('textos y color de la segunda vuelta (25-12-2026)', () => {
  it('quita lo que el evento no es y conserva las restricciones reales', () => {
    const { sinNegar } = require('../dist');
    assert.equal(sinNegar('Para adultos jóvenes que buscan rock nocturno. No es un evento infantil ni de feria.'), 'Para adultos jóvenes que buscan rock nocturno.');
    assert.equal(sinNegar('Rock en vivo, no un evento infantil.'), 'Rock en vivo.');
    for (const t of ['No es un evento para menores de 18 años.', 'No se permite reingreso.', 'El asiento no es numerado.', 'No es necesario imprimir tu boleto.', 'Un show para quien no conoce el circo.']) assert.equal(sinNegar(t), t);
  });

  it('en un circo rojo y amarillo el segundo bloque no es azul de tinta', () => {
    const [r, g, b] = canales(papelesDeColor({ primary: '#980106', secondary: '#064798', accent: '#b8c200' }, [['#bc202a', '#f0b515']], 'circo', 'claro').bloque);
    assert.ok(g > 90 && b < 170 && r < 60, `${r} ${g} ${b}`);
  });
});
