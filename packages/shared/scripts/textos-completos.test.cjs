const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const S = require('../dist');

const ctx = (fuente) => ({
  assets: ['photo:0'],
  facts: { startsAt: '2027-05-15T18:00:00.000Z', endsAt: null, offers: [] },
  ...(fuente === undefined ? {} : { fuente }),
});
// Más larga que cualquier límite, con una coma antes de la parte que se cortaba.
const LARGA = 'Acceso con código QR, que entra una sola vez ' + 'y se revisa con calma junto a la puerta principal '.repeat(8).trim();
const ficha = () => ({
  theme: {},
  hero: { kicker: 'Una noche', titleLight: '', titleBold: 'Torneo de barrio', intro: 'Juegos de barrio.', secondaryLabel: '', secondaryTarget: '', image: null },
  sections: [
    { type: 'highlights', id: 'vive', navLabel: 'Vive', title: 'Qué se vive', lead: 'Juegos.', items: [1, 2, 3].map((n) => ({ icon: 'star', name: `Juego ${n}`, blurb: `Cancha ${n}.` })) },
    { type: 'feature', id: 'zona', navLabel: 'Zona', title: 'La cancha', facts: [{ icon: 'pin', text: 'Pasto' }, { icon: 'pin', text: 'Gradas' }] },
    { type: 'band', id: 'franja', title: 'A jugar', lead: 'Toda la tarde.' },
    { type: 'tickets', id: 'boletos', navLabel: '', title: 'Tu entrada', perks: ['Gradas'], upcoming: [{ name: 'Final', blurb: 'Al cierre.', tag: 'Pronto' }] },
    { type: 'arrive', id: 'llegar', navLabel: '', title: 'Llega', hours: 'Abre a las 11:00', transport: 'Por la avenida.', faq: [{ q: '¿Hay gradas?', a: 'Sí, en dos lados.' }], notice: 'Compra aquí.' },
    { type: 'final', id: 'cierre', title: 'Nos vemos' },
  ],
  info: {
    about: ['Un torneo.', 'Dos canchas.'], audience: 'Equipos.', host: 'La liga.', stats: [], services: [{ title: 'Gradas', detail: 'Dos.' }],
    program: [{ time: '11:00', title: 'Inicio', detail: 'Primer juego.' }], transport: [{ title: 'En auto', detail: 'Por la avenida.' }],
    rules: ['Llega temprano.'], faq: [{ q: '¿Cuántas canchas hay?', a: 'Dos.' }],
  },
  seo: {},
});
const CAMPOS = [
  'hero.kicker', 'hero.titleBold', 'hero.intro',
  'sections.0.title', 'sections.0.lead', 'sections.0.items.0.name', 'sections.0.items.0.blurb',
  'sections.1.title', 'sections.1.facts.0.text', 'sections.2.title', 'sections.2.lead',
  'sections.3.title', 'sections.3.perks.0', 'sections.3.upcoming.0.blurb',
  'sections.4.title', 'sections.4.hours', 'sections.4.transport', 'sections.4.faq.0.q', 'sections.4.faq.0.a', 'sections.4.notice', 'sections.5.title',
  'info.about.0', 'info.audience', 'info.host', 'info.program.0.title', 'info.program.0.detail', 'info.transport.0.detail',
  'info.rules.0', 'info.faq.0.q', 'info.faq.0.a', 'info.services.0.detail',
];
const poner = (o, ruta, v) => {
  const k = ruta.split('.');
  const ultimo = k.pop();
  k.reduce((x, y) => x[y], o)[ultimo] = v;
};
const textos = (o) => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(textos) : []);

describe('ningún texto sale cortado a media frase (24-12-2026)', () => {
  it('fitWords cierra en frase, en coma con idea completa, o no corta', () => {
    assert.equal(S.fitWords('Acceso con código QR, que entra una sola vez', 8), 'Acceso con código QR');
    assert.equal(S.fitWords('Llega temprano. La fila crece cerca del inicio', 5), 'Llega temprano.');
    assert.equal(S.fitWords('Cabe justo. Y termina bien. Ya no cabe', 5), 'Cabe justo. Y termina bien.');
    // La condición sola no dice nada; un paréntesis no se queda abierto.
    for (const t of ['Si llegas después de la hora, entras en el intermedio', 'Zona para niños (juegos, pintura y globos) junto al escenario']) assert.equal(S.fitWords(t, 6), t);
  });

  for (const campo of CAMPOS) {
    it(`${campo}: completo o cerrado, y se pide corregir`, () => {
      const raw = ficha();
      poner(raw, campo, LARGA);
      const { page, issues } = S.validateStorefrontPage(raw, ctx());
      const salio = textos(page).filter((t) => t.startsWith('Acceso con'));
      assert.ok(salio.length > 0, 'el texto no se pierde');
      for (const t of salio) assert.ok(t === LARGA || t === 'Acceso con código QR', t);
      assert.ok(issues.some((i) => i.rule === 'texto-largo' && i.message.includes(LARGA)));
    });
  }
});

describe('relleno y datos sin fuente (24-12-2026)', () => {
  it('no manda a la persona a averiguar', () => {
    for (const t of [
      'Consulta en tu app de transporte la ruta más cercana.',
      'Revisa en el mapa si hay estacionamiento antes de salir de casa.',
      'Revisa antes de salir los objetos permitidos.',
    ]) assert.ok(S.sinDato(t), t);
    for (const t of ['Revisa el mapa antes de salir.', 'Revisa tu bandeja de correo no deseado.', 'Baja en la parada Fuertes y camina dos cuadras.']) assert.ok(!S.sinDato(t), t);
  });

  it('una regla que nadie dio pasa a pendientes; con fuente se queda', () => {
    const raw = ficha();
    raw.info.rules = ['Es de noche: lleva ropa abrigadora.', 'Llega temprano.'];
    raw.info.services = [{ title: 'Estacionamiento', detail: 'Junto a la entrada.' }];
    const sin = S.validateStorefrontPage(raw, ctx('Torneo de barrio en la cancha')).page;
    assert.deepEqual(sin.info.rules, ['Llega temprano.']);
    assert.deepEqual(sin.info.services, []);
    assert.equal(sin.pending.filter((p) => p.startsWith('Confirmar con el cliente')).length, 2);
    const con = S.validateStorefrontPage(raw, ctx('Pide llevar ropa cómoda. Hay estacionamiento.')).page;
    assert.equal(con.info.rules.length, 2);
    assert.equal(con.info.services.length, 1);
    // Fichas ya guardadas (sin la fuente a la mano): no se toca nada.
    assert.equal(S.validateStorefrontPage(raw, ctx()).page.info.rules.length, 2);
  });
});

describe('las rutas no repiten la portada (24-12-2026)', () => {
  const q = (t) => ({ q: t, a: 'Sí.' });
  it('reparte las preguntas sin repetir ni perder ninguna', () => {
    const portada = ['¿A qué hora empieza?', '¿Hay gradas?', '¿Dónde es el torneo?', '¿Puedo inscribir a mi equipo?'].map(q);
    const ruta = ['¿A qué hora empieza cada juego?', '¿Cuántas canchas hay?', '¿Quién arbitra los partidos?', '¿Cómo se define un empate?'].map(q);
    const r = S.repartirPreguntas(portada, ruta);
    assert.deepEqual(r.portada, portada);
    assert.deepEqual(r.ruta, ruta.slice(1));
    // La portada llega a seis con las que a la ruta le sobran de cuatro, y nunca pasa de ocho.
    const mas = ['¿Hay baños?', '¿Puedo llevar porra?', '¿Venden comida?', '¿Aceptan mascotas?'].map(q);
    const m = S.repartirPreguntas(portada.slice(0, 3), [...ruta.slice(1), ...mas]);
    assert.deepEqual([m.portada.length, m.ruta.length], [6, 4]);
    assert.equal(new Set([...m.portada, ...m.ruta].map((f) => f.q)).size, 10);
    // Con casi nada propio, la ruta las enseña todas.
    assert.deepEqual(S.repartirPreguntas(portada, []), { portada, ruta: portada });
  });

  it('distingue la misma pregunta de una parecida', () => {
    assert.ok(S.mismaPregunta('¿Hay estacionamiento?', '¿hay estacionamiento?'));
    assert.ok(!S.mismaPregunta('¿Qué hay el día 1?', '¿Qué hay el día 2?'));
    assert.ok(!S.mismaPregunta('¿Qué boleto compro para mis hijos?', '¿Dónde compro mi boleto?'));
  });

  it('el horario repetido no sale; el consejo o la hora de puertas sí', () => {
    const horas = ['15:00', '16:00'];
    assert.ok(S.soloRepiteHoras('Funciones a las 15:00 y a las 16:00', horas));
    assert.ok(!S.soloRepiteHoras('Puertas abiertas desde las 14:00', horas));
    assert.ok(!S.soloRepiteHoras('Llega 30 minutos antes de las 15:00', horas));
    assert.ok(!S.soloRepiteHoras('Funciones a las 15:00', []));
  });
});

describe('portada a todo lo ancho solo con una foto que aguante (24-12-2026)', () => {
  const foto = (ancho, alto, h) => S.leerEncuadre(S.conEncuadre('/a.webp', { x: 50, y: 40, tipo: 'foto', ancho, alto, caras: h ? [{ x: 10, y: 10, w: 40, h }] : [] }));
  it('decide por resolución y tamaño de la cara', () => {
    assert.ok(S.llenaPortada(foto(1920, 1280)));
    assert.ok(S.llenaPortada(foto(1920, 1280, 30)));
    assert.ok(!S.llenaPortada(foto(918, 1275)), 'chica');
    assert.ok(!S.llenaPortada(foto(1920, 1280, 70)), 'cara gigante');
    assert.ok(S.llenaPortada(S.leerEncuadre('/a.webp#foco=50,50&tipo=foto')), 'sin medidas, como antes');
  });
});

describe('fechas en hora de México (24-12-2026)', () => {
  it('una función de noche conserva su primer día y no gana uno de más', () => {
    const raw = ficha();
    raw.sections.splice(1, 0, { type: 'schedule', id: 'dias', navLabel: '', title: 'Funciones', note: '', entries: ['2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04'].map((date) => ({ date, label: 'Función' })) });
    // Viernes 1 a las 20:00 y domingo 3 a las 20:00 en Puebla.
    const facts = { startsAt: '2027-10-02T02:00:00.000Z', endsAt: '2027-10-04T02:00:00.000Z', offers: [] };
    const { page } = S.validateStorefrontPage(raw, { assets: ['photo:0'], facts });
    assert.deepEqual(page.sections.find((s) => s.type === 'schedule').entries.map((e) => e.date), ['2027-10-01', '2027-10-02', '2027-10-03']);
  });

  it('los días que dura salen de las fechas; cuánto dura el show, no', () => {
    assert.ok(!S.sinFuente('¿Cuántos días dura el evento? Son dos días.', ''));
    assert.ok(S.sinFuente('El show dura 90 minutos.', ''));
  });
});

describe('«Para quién» cabe en su tarjeta sin cortar frases', () => {
  const { PAGE_LIMITS, fitWords } = S;
  it('con su rótulo no pasa de 25 palabras y se queda en frases completas', () => {
    const largo = 'Familias con niños y adultos que quieran pasar una tarde de risas y color. Hay boleto de niños para edades de 2 a 12 años.';
    assert.ok(PAGE_LIMITS.audienceWords + 2 <= 25);
    assert.equal(fitWords(largo, PAGE_LIMITS.audienceWords), 'Familias con niños y adultos que quieran pasar una tarde de risas y color.');
  });
});
