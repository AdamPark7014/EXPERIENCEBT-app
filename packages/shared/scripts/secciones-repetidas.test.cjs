const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { atraccionesSinRepetir, dicenLoMismo, yaDicho } = require('../dist');

const it_ = (name, blurb) => ({ name, blurb });
const items = [
  it_('Escenario enorme', 'Luces de concierto y un montaje grande para cada banda.'),
  it_('Food trucks', 'Tacos y antojitos para comer entre banda y banda.'),
  it_('Acceso con QR', 'Cada boleto tiene un código que entra una sola vez.'),
  it_('Zona VIP', 'Acceso rápido, barra y baños propios.'),
];
const otros = [
  'VIP: acceso rápido, barra y baños propios',
  'Sí. Cada boleto tiene un código QR único y entra una sola vez al recinto.',
  'Sí, hay food trucks en la explanada con tacos y antojitos.',
];
const nombres = (l) => l.map((x) => x.name);

describe('secciones que dicen lo mismo', () => {
  it('omite solo lo que otra sección ya dice completo', () => {
    assert.deepEqual(nombres(atraccionesSinRepetir(items, otros)), ['Escenario enorme', 'Food trucks']);
    // En una ruta sin preguntas, el QR no está dicho: se queda.
    assert.deepEqual(nombres(atraccionesSinRepetir(items, otros.slice(0, 1))), ['Escenario enorme', 'Food trucks', 'Acceso con QR']);
    assert.deepEqual(atraccionesSinRepetir(items, []), items);
  });

  it('un dato de más, otro número o el sentido contrario no son repetición', () => {
    assert.equal(yaDicho('Acceso rápido, barra, baños propios y estacionamiento', otros), false);
    assert.equal(yaDicho('Niños de 2 a 10 años', ['Boleto para niños de 2 a 12 años']), false);
    assert.equal(yaDicho('Función de 15:30', ['Función de 15:00']), false);
    assert.equal(yaDicho('Se permite entrar con mascotas', ['No se permite entrar con mascotas']), false);
    assert.equal(yaDicho('Boleto para niños', ['Boletos para niños de 2 a 12 años']), true);
    // Un dato repartido en dos renglones no está completo en ninguno.
    assert.equal(yaDicho('Barra y juegos', ['Barra propia', 'Juegos para niños']), false);
    assert.equal(yaDicho('Rock', ['Noche de rock']), false);
    // El título trae su propio dato: no se pierde aunque el texto de abajo esté repetido.
    assert.equal(yaDicho('Llega con tiempo de sobra.', ['Llega con tiempo de sobra a tu función.'], 'Estacionamiento gratis'), false);
  });

  it('nunca quita la atracción de la foto ni deja la sección vacía', () => {
    assert.deepEqual(nombres(atraccionesSinRepetir(items, otros, 3)), ['Escenario enorme', 'Food trucks', 'Zona VIP']);
    const dos = items.slice(2);
    assert.deepEqual(atraccionesSinRepetir(dos, otros), dos);
  });

  it('une la sede con las formas de llegar solo si repiten', () => {
    const sede = ['Auditorio Metropolitano', 'Blvd. Héroes del 5 de Mayo, Centro Expositor, Los Fuertes, Puebla', 'Llega unos minutos antes de tu función'];
    const repite = ['En auto', 'Ubica el Auditorio Metropolitano en el mapa antes de salir.', 'Transporte público', 'Consulta las rutas hacia Los Fuertes y el Centro Expositor, y llega con 30 minutos de margen.'];
    const propio = ['Metro', 'Línea 2, estación Hidalgo, salida norte.', 'Estacionamiento', 'Entrada por la calle 5 con cupo para 300 autos.'];
    assert.equal(dicenLoMismo(sede, repite), true);
    assert.equal(dicenLoMismo(sede, propio), false);
    // Justo la mitad también es repetir (ficha real, con sus horas).
    assert.equal(dicenLoMismo([...sede.slice(0, 2), 'Llega unos minutos antes de tu función, a las 15:00 o a las 16:00.'], repite), true);
    assert.equal(dicenLoMismo(['Auditorio'], ['Auditorio']), false);
  });
});
