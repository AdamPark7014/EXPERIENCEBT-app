const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { atraccionDe } = require('../dist');

const de = (alt, items) => {
  const k = atraccionDe(items.map(([name, blurb = '']) => ({ name, blurb })), alt);
  return k === -1 ? null : items[k][0];
};
const VIP = ['Zona VIP', 'Acceso rápido, barra y baños propios.'];
const QR = ['Acceso con QR', 'Cada boleto tiene un código que entra una sola vez.'];

describe('la foto va con la atracción que se ve en ella', () => {
  const noche = [
    ['Escenario de gran formato', 'Luces, pantallas y sonido para una noche de rock en vivo.'],
    ['Food trucks', 'Comida de calle en varias unidades durante el concierto.'],
    VIP,
  ];
  it('el puesto de tacos es de «Food trucks», no del escenario', () => {
    assert.equal(de('Puesto de tacos con cocineros atendiendo a clientes de noche (imagen ilustrativa)', noche), 'Food trucks');
  });
  it('sin food trucks en la lista, los tacos no son de nadie', () => {
    assert.equal(de('Puesto de tacos con cocineros atendiendo a clientes de noche (imagen ilustrativa)', [noche[0], VIP, QR]), null);
  });
  it('la banda no se va con los food trucks aunque su texto diga «concierto»', () => {
    const banda = 'Músicos con guitarra y humo';
    assert.equal(de(banda, [noche[1], VIP, QR]), null);
    assert.equal(de(banda, [noche[1], ['Bandas mexicanas', 'Rock en vivo.'], VIP]), 'Bandas mexicanas');
    assert.equal(de('Vista aérea del escenario al anochecer', noche), 'Escenario de gran formato');
  });
  it('una foto que no dice nada de las atracciones no es de ninguna', () => {
    assert.equal(de('Fachada de un edificio antiguo', noche), null);
    assert.equal(de('', noche), null);
  });
  // Las fichas guardadas del 24-12-2026: las que traían foto y, con una foto de cada tema, las que no.
  it('fichas guardadas de Noche', () => {
    const a = [['Food trucks', 'Comida de calle servida desde los food trucks del evento.'], ['Zona VIP', 'Acceso rápido, barra y baños propios para quien compre VIP.'], ['Acceso con QR', 'Tu entrada digital entra una sola vez. Llega con el código listo.']];
    const b = [['Escenario enorme', 'Luces, pantallas y sonido para una noche de rock al aire libre.'], ['Bandas mexicanas', 'Rock en vivo sobre el escenario principal, con bandas de México.'], ['Food trucks', 'Comida de calle en la explanada, con puestos sobre ruedas.']];
    const c = [['Escenario enorme', 'Luces de concierto y un montaje grande para cada banda.'], ['Food trucks', 'Tacos y antojitos para comer entre banda y banda.'], QR, VIP];
    assert.equal(de('Personal de un food truck sirviendo tacos a clientes de noche (imagen ilustrativa).', a), 'Food trucks');
    assert.equal(de('Food truck con tacos y tres personas sirviendo, de noche (imagen ilustrativa).', b), 'Food trucks');
    assert.equal(de('Cocineros sirviendo tacos en un food truck al anochecer (imagen ilustrativa).', c), 'Food trucks');
  });
  it('fichas guardadas de Payasos', () => {
    const a = [['Para toda la familia', 'Un show de payasos para que chicos y grandes se rían juntos, sin importar la edad.'], ['Boleto para niños', 'Entrada especial para niños de 2 a 12 años. Los adultos compran boleto general.'], ['Estilo circo', 'Colores vivos y payasos al estilo de carpa, para pasar la tarde con mucha diversión.']];
    const b = [['Payasos de circo', 'Personajes con vestuario de colores, como en la pista de un circo.'], ['Para toda la familia', 'Un show pensado para que niños y adultos se diviertan juntos.'], ['Funciones por la tarde', 'Dos funciones el mismo día, a las 15:00 y a las 16:00.']];
    const foto = 'Payasos con vestuario de colores junto a un elefante bebé (imagen ilustrativa).';
    assert.equal(de(foto, a), 'Estilo circo');
    assert.equal(de(foto, b), 'Payasos de circo');
  });
  it('fichas guardadas de teatro y voleibol', () => {
    const obra = [['Drama con humor', 'Una historia familiar que alterna lo serio y lo divertido.'], ['Tres hermanas', 'Vuelven a la casa de su abuela y se reencuentran entre ellas.'], ['Obra original', 'Una obra original de Compañía Telón de Barro.'], ['Charla con el elenco', 'El domingo 3 de octubre hay charla con el elenco.']];
    assert.equal(de('Tres hermanas sentadas a una mesa', obra), 'Tres hermanas');
    assert.equal(de('Puesto de tacos de noche', obra), null);
    const copa = [['Dieciséis equipos', 'Equipos de barrio en las ramas femenil y varonil.'], ['Porras de cada barrio', 'Cada barrio llega con su porra. El ambiente es familiar.'], ['Venta de comida', 'Hay venta de comida en la sede durante el torneo.'], ['Estacionamiento gratis', 'La sede tiene estacionamiento gratis para los asistentes.']];
    assert.equal(de('Jugadoras saltando junto a la red', copa), 'Dieciséis equipos');
    assert.equal(de('Gradas llenas con banderas', copa), 'Porras de cada barrio');
    assert.equal(de('Antojitos en una plancha', copa), 'Venta de comida');
  });
});
