const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  validateStorefrontPage,
  autoThemeTokens,
  contrastRatio,
  eventDays,
  fitWords,
  pageWordCount,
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
    const { page } = validateStorefrontPage(raw, ctx);
    assert.equal(page.hero.secondaryLabel, 'Ver cartelera');
    const blurb = page.sections.find((s) => s.type === 'highlights').items[0].blurb;
    assert.equal(blurb.split(' ').length, PAGE_LIMITS.cardWords);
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
