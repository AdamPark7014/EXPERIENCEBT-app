const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  validateStorefrontPage,
  autoThemeTokens,
  contrastRatio,
  eventDays,
  fitWords,
  pageWordCount,
  phoneHeight,
  sobranEnTelefono,
  galleryAssets,
  PAGE_LIMITS,
  STOREFRONT_PAGE_JSON_SCHEMA,
} = require('../dist/storefront-page.js');

const ctx = {
  assets: ['cover', 'photo:0', 'photo:1'],
  facts: { startsAt: '2027-04-22T16:00:00.000Z', endsAt: '2027-05-10T05:59:00.000Z' },
};

/** Ficha parecida a la portada de la Feria (la que sacó 10/10). */
function feria() {
  return {
    theme: { fontPair: 'festiva', surface: 'claro' },
    hero: {
      kicker: 'Edición 2027',
      titleLight: 'La fiesta más grande',
      titleBold: 'de Puebla',
      intro: 'Dieciocho días de música, juegos, mole y fuegos artificiales en Los Fuertes. Tu entrada incluye el Teatro del Pueblo.',
      secondaryLabel: 'Ver cartelera',
      secondaryTarget: 'teatro',
      image: { asset: 'cover', alt: 'Rueda de la fortuna iluminada de noche' },
    },
    sections: [
      {
        type: 'stats',
        id: 'cifras',
        items: [
          { value: '+2 M', label: 'visitantes' },
          { value: '18', label: 'días de fiesta' },
          { value: '+300', label: 'artistas' },
          { value: '10', label: 'pabellones' },
        ],
        note: 'Cifras de la edición 2026',
      },
      {
        type: 'highlights',
        id: 'atracciones',
        navLabel: 'Atracciones',
        title: 'Ciudad de fiesta',
        lead: 'Escenarios, pabellones y cocinas por dieciocho días.',
        items: [
          { icon: 'mic', name: 'Teatro del Pueblo', blurb: 'Conciertos cada noche, incluidos con tu entrada.' },
          { icon: 'flame', name: 'Palenque', blurb: 'Los grandes del regional en formato íntimo.' },
          { icon: 'ferris', name: 'Juegos mecánicos', blurb: 'Rueda de la fortuna y montañas hasta tarde.' },
          { icon: 'store', name: 'Pabellones', blurb: 'Tecnología, artesanos y el país invitado.' },
          { icon: 'food', name: 'Cocineras', blurb: 'Mole poblano, chalupas y cemitas.' },
        ],
      },
      {
        type: 'feature',
        id: 'teatro',
        navLabel: 'Teatro del Pueblo',
        title: 'Teatro del Pueblo',
        accent: 'Pueblo',
        image: { asset: 'photo:0', alt: 'Concierto al aire libre (imagen ilustrativa)' },
        facts: [
          { icon: 'mic', text: 'Un concierto cada noche' },
          { icon: 'clock', text: 'Desde las 21:00' },
          { icon: 'ticket', text: 'Incluido con tu entrada' },
        ],
        flip: false,
      },
      { type: 'tickets', id: 'boletos', navLabel: 'Boletos', title: 'Tu entrada', perks: ['Teatro del Pueblo incluido'], upcoming: [] },
      {
        type: 'arrive',
        id: 'llegar',
        navLabel: 'Cómo llegar',
        title: 'Cómo llegar',
        image: { asset: 'photo:9', alt: 'no existe' },
        hours: '10:00 a 2:00',
        transport: 'Rutas nocturnas y taxis',
        faq: [{ q: '¿Puedo entrar varias veces?', a: 'No, cada QR entra una sola vez.' }],
        notice: 'Compra solo en este sitio o en taquillas autorizadas.',
      },
      { type: 'final', id: 'cierre', title: 'Nos vemos en la feria' },
    ],
    seo: { title: 'Feria de Puebla 2027', description: 'Boletos oficiales de la Feria de Puebla 2027.' },
    sources: ['https://www.chilango.com/', 'javascript:alert(1)'],
    pending: ['Confirmar fechas 2027'],
  };
}

describe('validateStorefrontPage', () => {
  it('acepta la ficha de la Feria sin problemas que pidan a la IA', () => {
    const { page, issues, fixed } = validateStorefrontPage(feria(), ctx);
    assert.deepEqual(issues, []);
    // 5 atracciones → 4 (sin tarjeta huérfana)
    assert.equal(page.sections.find((s) => s.type === 'highlights').items.length, 4);
    // Imagen que no existe → se quita
    assert.equal(page.sections.find((s) => s.type === 'arrive').image, null);
    assert.ok(fixed.some((f) => f.includes('huérfana')));
    assert.deepEqual(page.sources, ['https://www.chilango.com/']);
    assert.ok(pageWordCount(page) < PAGE_LIMITS.pageWords);
  });

  it('marca precios inventados, inglés y relleno', () => {
    const raw = feria();
    raw.hero.intro = 'Boletos desde $50 para toda la familia.';
    raw.sections[1].lead = 'Get your tickets now for the best fair.';
    raw.sections[2].facts[0].text = 'Bienvenidos al mejor show';
    const { issues } = validateStorefrontPage(raw, ctx);
    const rules = issues.map((i) => i.rule).sort();
    assert.deepEqual(rules, ['idioma-mezclado', 'precio-inventado', 'texto-relleno']);
  });

  it('quita emojis, pone botones en minúsculas de oración y recorta sin «…»', () => {
    const raw = feria();
    raw.hero.secondaryLabel = 'VER CARTELERA 🎉';
    raw.sections[1].items[0].blurb = Array.from({ length: 40 }, (_, i) => `palabra${i}`).join(' ');
    const { page, issues } = validateStorefrontPage(raw, ctx);
    assert.equal(page.hero.secondaryLabel, 'Ver cartelera');
    const blurb = page.sections.find((s) => s.type === 'highlights').items[0].blurb;
    // 24-12-2026: sin dónde cerrar la frase no se corta a la mitad; queda completa y la IA la reescribe.
    assert.equal(blurb.split(' ').length, 40);
    assert.ok(issues.some((i) => i.rule === 'texto-largo' && i.path === 'sections[1].items[0].blurb' && i.message.includes(`${PAGE_LIMITS.cardWords} palabras`)));
    assert.ok(!blurb.includes('…'));
  });

  it('agrega boletos y cierre si faltan, y pone las cifras arriba', () => {
    const raw = feria();
    raw.sections = [raw.sections[1], raw.sections[0], raw.sections[2]];
    const { page } = validateStorefrontPage(raw, ctx);
    const types = page.sections.map((s) => s.type);
    assert.equal(types[0], 'stats');
    assert.equal(types.at(-1), 'final');
    assert.equal(types.filter((t) => t === 'tickets').length, 1);
  });

  it('detecta secciones repetidas', () => {
    const raw = feria();
    raw.sections.splice(2, 0, { ...raw.sections[1], id: 'otra' });
    const { issues } = validateStorefrontPage(raw, ctx);
    assert.ok(issues.some((i) => i.rule === 'secciones-repetidas'));
  });

  it('el calendario solo acepta días del evento', () => {
    const raw = feria();
    raw.sections.splice(3, 0, {
      type: 'schedule',
      id: 'noches',
      navLabel: 'Cartelera',
      title: 'Noches del teatro',
      note: 'Cartelera 2027 a inicios de año',
      entries: [
        { date: '2027-04-24', label: 'Artista uno' },
        { date: '2030-01-01', label: 'Fuera de fechas' },
      ],
    });
    const { page } = validateStorefrontPage(raw, ctx);
    assert.deepEqual(page.sections.find((s) => s.type === 'schedule').entries.map((e) => e.date), ['2027-04-24']);
  });

  it('basura no rompe: sale una página mínima con boletos y cierre', () => {
    const { page, issues } = validateStorefrontPage({ sections: 'x' }, ctx);
    assert.deepEqual(page.sections.map((s) => s.type), ['tickets', 'final']);
    assert.ok(issues.some((i) => i.rule === 'escaparate-incompleto'));
  });
});

describe('autoThemeTokens', () => {
  for (const surface of ['claro', 'oscuro']) {
    for (const brand of [
      { primary: '#5b2a86', secondary: '#ffb703', accent: '#e6007e' },
      { primary: '#ffffff', secondary: '#ffff00', accent: '#00ff00' },
      { primary: '#000000', secondary: '#111111', accent: null },
      { primary: 'rojo', secondary: '', accent: null },
    ]) {
      it(`${surface} ${brand.primary}/${brand.accent}: contraste del capataz`, () => {
        const t = autoThemeTokens(brand, surface);
        assert.ok(contrastRatio(t['--auto-ink'], t['--auto-bg']) >= 7, 'texto');
        assert.ok(contrastRatio(t['--auto-muted'], t['--auto-soft']) >= 4.5, 'texto secundario');
        assert.ok(contrastRatio(t['--auto-action'], t['--auto-on-action']) >= 4.5, 'botón');
        assert.ok(contrastRatio(t['--auto-deep'], t['--auto-deep-ink']) >= 7, 'sección oscura');
        assert.ok(contrastRatio(t['--auto-accent-ink'], surface === 'oscuro' ? t['--auto-bg'] : t['--auto-soft']) >= 4.5, 'acento');
      });
    }
  }
});

describe('utilidades', () => {
  it('eventDays cuenta en hora de México', () => {
    const days = eventDays('2027-04-22T16:00:00.000Z', '2027-05-10T05:59:00.000Z');
    assert.equal(days[0], '2027-04-22');
    assert.equal(days.at(-1), '2027-05-09');
    assert.equal(days.length, 18);
  });
  it('una noche que termina de madrugada es un solo día', () => {
    // 8 p. m. a 2 a. m., hora de México.
    assert.deepEqual(eventDays('2027-09-18T02:00:00.000Z', '2027-09-18T08:00:00.000Z'), ['2027-09-17']);
    // Tres noches: 1, 2 y 3 de octubre, la última hasta la 1 a. m.
    assert.equal(eventDays('2027-10-02T02:00:00.000Z', '2027-10-04T07:00:00.000Z').length, 3);
    // De mañana y corto: el mismo día, nunca cero.
    assert.deepEqual(eventDays('2027-06-12T15:00:00.000Z', '2027-06-12T16:00:00.000Z'), ['2027-06-12']);
  });
  it('fitWords corta en fin de frase', () => {
    assert.equal(fitWords('Uno dos tres. Cuatro cinco seis siete', 5), 'Uno dos tres.');
  });
  it('el esquema no usa restricciones que structured outputs no acepta', () => {
    const json = JSON.stringify(STOREFRONT_PAGE_JSON_SCHEMA);
    for (const k of ['minLength', 'maxLength', 'maxItems', 'minimum', 'maximum', 'pattern']) {
      assert.ok(!json.includes(`"${k}"`), k);
    }
  });
  it('el esquema cabe en la gramática de structured outputs (sin uniones ni enums largos)', () => {
    // 13-12-2026: la unión de 7 tipos de sección dio 400 «compiled grammar is too large» en la Puerta IA.
    const json = JSON.stringify(STOREFRONT_PAGE_JSON_SCHEMA);
    assert.ok(!json.includes('"anyOf"') && !json.includes('"oneOf"'), 'sin anyOf/oneOf');
    assert.ok(json.length < 7000, `esquema de ${json.length} caracteres`);
  });
  it('acepta secciones planas con los campos de otros tipos vacíos', () => {
    const page = feria();
    const flat = page.sections.map((s) => ({
      navLabel: '', title: '', lead: '', accent: '', note: '', image: { asset: '', alt: '' }, flip: false,
      hours: '', transport: '', notice: '', items: [], facts: [], entries: [], perks: [], upcoming: [], faq: [],
      ...s,
    }));
    const a = validateStorefrontPage(page, ctx);
    const b = validateStorefrontPage({ ...page, sections: flat }, ctx);
    assert.deepEqual(b.page.sections, a.page.sections);
    assert.deepEqual(b.issues, a.issues);
  });
  it('quita el botón secundario que repite «Ver boletos»', () => {
    const page = feria();
    page.hero.secondaryLabel = 'Ver boletos';
    page.hero.secondaryTarget = 'boletos';
    const { page: out } = validateStorefrontPage(page, ctx);
    assert.equal(out.hero.secondaryLabel, '');
    assert.equal(out.hero.secondaryTarget, '');
  });
  it('marca solo en grises: el botón de compra toma un color con saturación', () => {
    const t = autoThemeTokens({ primary: '#374151', secondary: '#6b7280', accent: '#9ca3af' }, 'claro');
    assert.notEqual(t['--auto-action'].toLowerCase(), '#9ca3af');
    assert.ok(contrastRatio(t['--auto-action'], t['--auto-on-action']) >= 4.5);
  });
});

describe('secciones ricas (13-12-2026)', () => {
  const ctx5 = { ...ctx, assets: ['cover', 'photo:0', 'photo:1', 'photo:2', 'photo:3', 'photo:4'] };
  function rica() {
    const page = feria();
    page.theme = { fontPair: 'urbana', surface: 'oscuro', hero: 'cartel', motif: 'rayos' };
    const final = page.sections.pop();
    page.sections = page.sections.filter((s) => s.type !== 'highlights' && s.type !== 'stats');
    page.sections.push(
      { type: 'lineup', id: 'cartel', navLabel: 'Cartel', title: 'Así sonó el teatro', note: 'Cartelera 2026', entries: ['Morat', 'Belinda', 'Ozuna', 'Toto'].map((label) => ({ date: '', label })) },
      { type: 'marquee', id: 'cinta', perks: ['Mole poblano', 'Cemitas', 'Fuegos artificiales', 'Lucha libre'] },
      { type: 'gallery', id: 'fotos', navLabel: '', title: 'Así se vive', lead: 'Fotos de 2026.' },
      final,
    );
    return page;
  }
  it('acepta cartel de artistas, cinta, galería y el tema nuevo', () => {
    const { page, issues } = validateStorefrontPage(rica(), ctx5);
    const types = page.sections.map((s) => s.type);
    for (const t of ['lineup', 'marquee', 'gallery']) assert.ok(types.includes(t), `falta ${t}`);
    // La escena ilustrada se deduce del evento cuando la ficha no la trae (páginas de antes del 14-12-2026).
    assert.deepEqual(page.theme, { fontPair: 'urbana', surface: 'oscuro', hero: 'cartel', motif: 'rayos', scene: 'feria' });
    assert.equal(page.sections.find((s) => s.type === 'marquee').words.length, 4);
    assert.ok(!issues.some((i) => i.rule === 'pagina-larga'), JSON.stringify(issues));
  });
  it('la galería solo usa fotos que no salen en otra sección y se quita si sobran menos de 3', () => {
    const { page } = validateStorefrontPage(rica(), ctx5);
    const used = new Set(page.sections.flatMap((s) => (s.image ? [s.image.asset] : [])));
    const free = galleryAssets(page, ctx5.assets);
    assert.ok(free.every((a) => !used.has(a)));
    const pocas = validateStorefrontPage(rica(), { ...ctx, assets: ['cover', 'photo:0', 'photo:1'] });
    assert.ok(!pocas.page.sections.some((s) => s.type === 'gallery'));
  });
  it('la cinta que repite los nombres de las tarjetas vuelve como sección repetida', () => {
    const page = feria();
    const names = page.sections.find((s) => s.type === 'highlights').items.map((i) => i.name);
    page.sections.splice(1, 0, { type: 'marquee', id: 'cinta', perks: names.slice(0, 4) });
    const { issues } = validateStorefrontPage(page, ctx);
    assert.ok(issues.some((i) => i.rule === 'secciones-repetidas' && /cinta/.test(i.message)));
  });
  it('si la página pasaría de 8 pantallas en el teléfono, guarda lo de apoyo solo ahí; en computadora sale todo', () => {
    const page = rica();
    const final = page.sections.pop();
    page.sections.push(
      ...feria().sections.filter((s) => s.type !== 'final'),
      { type: 'band', id: 'noche', title: 'Dieciocho noches de fiesta', lead: 'La rueda se enciende.', image: { asset: 'photo:3', alt: 'Rueda iluminada' } },
      final,
    );
    const budget = PAGE_LIMITS.phoneScreensMax * PAGE_LIMITS.phoneScreenPx;
    assert.ok(phoneHeight(page.sections, 5) > budget);
    const { page: out, issues, fixed } = validateStorefrontPage(page, ctx5);
    assert.ok(fixed.some((f) => /en el teléfono no salen/.test(f)));
    const fuera = sobranEnTelefono(out.sections, 5); assert.ok(fuera.size > 0 && [...fuera].every((id) => out.sections.some((x) => x.id === id)));
    const enTelefono = out.sections.filter((s) => !fuera.has(s.id));
    assert.ok(['tickets', 'arrive', 'final'].every((t) => enTelefono.some((s) => s.type === t)));
    // O cupo, o solo queda lo esencial y se le avisa a la IA.
    assert.ok(phoneHeight(enTelefono, 5) <= budget || issues.some((i) => i.rule === 'pagina-larga'));
    assert.ok(out.sections.some((s) => s.type === 'tickets'));
    assert.equal(out.sections[out.sections.length - 1].type, 'final');
  });
  it('el alto en el teléfono cuenta lo que la tienda agrega sola con las fotos', () => {
    const sections = rica().sections.filter((s) => s.type !== 'gallery');
    assert.ok(phoneHeight(sections, 5) > phoneHeight(sections, 0));
  });
  it('el color de adorno nunca es un negro o gris de marca', () => {
    const t = autoThemeTokens({ primary: '#c8102e', secondary: '#111111', accent: '#ffd400' }, 'oscuro');
    assert.notEqual(t['--auto-pop'].toLowerCase(), '#111111');
    assert.ok(contrastRatio(t['--auto-pop-ink'], t['--auto-deep']) >= 4.5);
  });
});

describe('escena ilustrada (14-12-2026)', () => {
  const { inferScene, AUTO_SCENES } = require('../dist/storefront-page.js');
  it('deduce la escena por lo que dice el evento', () => {
    assert.equal(inferScene('Show de Payasos Chispitas'), 'circo');
    assert.equal(inferScene('Noche de Rock en Vivo'), 'concierto');
    assert.equal(inferScene('Feria de Puebla 2027 con Teatro del Pueblo'), 'feria');
    assert.equal(inferScene('Monólogos de comedia'), 'teatro');
    assert.equal(inferScene('Congreso de tecnología'), 'charla');
    assert.equal(inferScene('Reunión anual'), 'fiesta');
    assert.ok(AUTO_SCENES.includes(inferScene('Festival del mezcal')));
  });
});

describe('sitio de varias rutas (14-12-2026)', () => {
  const faq = (n) => Array.from({ length: n }, (_, j) => ({ q: `¿Pregunta distinta número ${j + 1}?`, a: 'Sí, así es.' }));
  it('una ficha de antes (sin info) sigue valiendo y sale con info vacía', () => {
    const { page, issues } = validateStorefrontPage(feria(), ctx);
    assert.deepEqual(page.info.about, []);
    assert.ok(!issues.some((i) => i.rule === 'ruta-vacia'));
  });
  it('con info corta devuelve «ruta-vacia»; completa, la conserva', () => {
    const corta = validateStorefrontPage({ ...feria(), info: { about: ['Un solo párrafo del evento.'], audience: '', program: [], transport: [], rules: [], faq: [] } }, ctx);
    assert.ok(corta.issues.some((i) => i.rule === 'ruta-vacia' && i.path === 'info.about'));
    const info = {
      about: ['La feria reúne música, juegos y comida durante tres semanas.', 'Cada día hay un programa distinto para toda la familia.'],
      audience: 'Familias y grupos de amigos.',
      program: [{ time: 'Al llegar', title: 'Puertas abiertas', detail: 'Entra con tu código QR.' }],
      transport: [{ title: 'En auto', detail: 'Hay estacionamiento en el recinto.' }],
      rules: ['Cada boleto vale para un solo día.'],
      faq: faq(6),
    };
    const ok = validateStorefrontPage({ ...feria(), info }, ctx);
    assert.ok(!ok.issues.some((i) => i.rule === 'ruta-vacia'), JSON.stringify(ok.issues));
    assert.equal(ok.page.info.about.length, 2);
    assert.equal(ok.page.info.program[0].title, 'Puertas abiertas');
    assert.equal(ok.page.info.faq.length, 6);
  });
});

describe('esquemas de la IA en dos llamadas (14-12-2026)', () => {
  it('la ficha no pide info y las rutas van en su propio esquema chico', () => {
    const { STOREFRONT_PAGE_JSON_SCHEMA, STOREFRONT_INFO_JSON_SCHEMA } = require('../dist/storefront-page.js');
    // Con info dentro, la Puerta IA respondió 400 «compiled grammar is too large».
    assert.ok(!STOREFRONT_PAGE_JSON_SCHEMA.properties.info);
    assert.ok(!STOREFRONT_PAGE_JSON_SCHEMA.required.includes('info'));
    assert.deepEqual(STOREFRONT_INFO_JSON_SCHEMA.required, ['info']);
    assert.ok(JSON.stringify(STOREFRONT_INFO_JSON_SCHEMA).length < 2000);
  });
});

const { limpiarFicha, momentoCorto, perksForOffer, sinDato, sinRelleno } = require('../dist/ficha-limpia.js');

describe('textos que no se enseñan (24-12-2026)', () => {
  const infoMala = () => ({
    about: ['Un show de payasos para toda la familia. La duración aún se confirma.', 'Hay dos funciones el mismo día.'],
    audience: 'Familias con niños.',
    program: [
      { time: 'Antes de tu', title: 'Llegada', detail: 'Llega unos minutos antes para ubicar la entrada.' },
      { time: '15:00', title: 'Primera función', detail: 'Show de payasos al estilo circo.' },
      { time: 'Al terminar tu', title: 'Salida', detail: 'Consulta antes de tu visita la duración del show y la hora de apertura de puertas.' },
    ],
    transport: [
      { title: 'En auto', detail: 'Ubica el Auditorio en el mapa antes de salir. El estacionamiento cercano aún se confirma.' },
      { title: 'Transporte público', detail: 'Por confirmar.' },
    ],
    rules: ['Cada QR entra una sola vez.'],
    faq: [
      { q: '¿Cuánto dura el show?', a: 'La duración aún se confirma. La publicaremos en esta página.' },
      { q: '¿Hay asientos numerados?', a: 'Aún no confirmamos el tipo de asiento.' },
      { q: '¿Puedo cambiar de función?', a: 'Cada boleto es de una función. Confirma las condiciones de cambio antes de comprar.' },
      { q: '¿Los niños pagan?', a: 'Sí, desde los 2 años con el boleto de niños.' },
    ],
    stats: [],
    host: '',
    services: [],
  });
  const revisa = (info) => {
    assert.deepEqual(info.program.map((p) => [p.time, p.title]), [['Antes', 'Llegada'], ['15:00', 'Primera función']]);
    assert.deepEqual(info.faq.map((f) => f.q), ['¿Los niños pagan?']);
    assert.deepEqual(info.transport, [{ title: 'En auto', detail: 'Ubica el Auditorio en el mapa antes de salir.' }]);
    assert.equal(info.about[0], 'Un show de payasos para toda la familia.');
    assert.ok(!/confirma|consulta/i.test(JSON.stringify(info)));
  };

  it('la hora del programa sale completa o vacía, nunca a media frase', () => {
    assert.equal(momentoCorto('Antes de tu función'), 'Antes de tu función');
    assert.equal(momentoCorto('Al terminar tu'), 'Al terminar');
    assert.equal(momentoCorto('Al terminar tu función de la tarde'), 'Al terminar tu función');
    assert.equal(momentoCorto('3:00 p. m.'), '3:00 p. m.');
    assert.equal(momentoCorto('Durante todo el'), '');
    assert.ok(!/\b(?:tu|de|la|el)$/.test(fitWords('Llega temprano para ocupar tu lugar en la fila de tu función', 10)));
  });

  it('distingue el relleno de un consejo que sí sirve', () => {
    for (const t of ['Puertas por confirmar', 'Esa regla todavía no está confirmada.', 'Consulta esta página antes de tu visita.']) assert.ok(sinDato(t), t);
    for (const t of [
      'Ubica el Auditorio en el mapa antes de salir.',
      'Consulta la ruta en el mapa antes de ir.',
      'Revisa la edad de cada persona antes de comprar.',
      'Tu lugar queda confirmado al pagar.',
      'Aún puedes entrar durante los primeros minutos.',
    ]) assert.ok(!sinDato(t), t);
    assert.equal(sinRelleno('Abre a las 3:00 p. m. en punto.'), 'Abre a las 3:00 p. m. en punto.');
  });

  it('el validador limpia lo que escribe la IA', () => {
    const r = validateStorefrontPage({ ...feria(), info: infoMala() }, ctx);
    revisa(r.page.info);
    assert.ok(r.fixed.some((f) => f.startsWith('info.faq')));
  });

  it('una ficha ya guardada sale limpia, y limpiarla otra vez no la cambia', () => {
    const { page } = validateStorefrontPage(feria(), ctx);
    const sections = page.sections.map((s) => (s.type === 'arrive' ? { ...s, hours: 'Puertas por confirmar' } : s));
    const una = limpiarFicha({ ...page, sections, info: infoMala() });
    revisa(una.info);
    assert.equal(una.sections.find((s) => s.type === 'arrive').hours, '');
    assert.deepEqual(limpiarFicha(una), una);
    const { info, ...sinInfo } = page;
    assert.equal(limpiarFicha(sinInfo).info, undefined);
  });

  const boletos = ['General', 'Niños (2 a 12 años)'];
  const lista = ['Acceso a la función de 15:00 o 16:00', 'Boleto para niños de 2 a 12 años', 'Zona de niños con juegos'];

  it('un boleto no presume el beneficio de otro', () => {
    assert.deepEqual(perksForOffer(lista, 'General', boletos), [lista[0], lista[2]]);
    assert.deepEqual(perksForOffer(lista, boletos[1], boletos), lista);
    assert.deepEqual(perksForOffer(['VIP: barra propia', 'Entrada con QR', 'Horario: 20:00'], 'General', ['General', 'VIP']), ['Entrada con QR', 'Horario: 20:00']);
    assert.deepEqual(perksForOffer(['VIP: barra propia'], 'VIP', ['General', 'VIP']), ['Barra propia']);
    assert.deepEqual(perksForOffer(['Acceso general'], 'General', ['General']), ['Acceso general']);
  });

  it('el validador etiqueta el beneficio con su boleto', () => {
    const raw = feria();
    raw.sections[3].perks = lista;
    const offers = boletos.map((name) => ({ zone: name, name, price: 1, description: null, available: true }));
    const { page } = validateStorefrontPage(raw, { ...ctx, facts: { ...ctx.facts, offers } });
    const perks = page.sections.find((s) => s.type === 'tickets').perks;
    assert.equal(perks[1], 'Niños: Boleto para niños de 2 a 12 años');
    assert.deepEqual(perksForOffer(perks, 'General', boletos), [lista[0], lista[2]]);
    assert.deepEqual(perksForOffer(perks, boletos[1], boletos), lista);
  });
});
