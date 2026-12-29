import { PAGE_LIMITS } from '@boletera/shared';
import { LlmIncompleteError, usageCostUsd, type LlmUsage } from '../llm/llm-client.service';
import { PAGE_SYSTEM_PROMPT } from './page-prompt';
import { PageStudioService, factsBrief, readableText } from './page-studio.service';
import {
  emptyPageState,
  readPageState,
  type StorefrontPageState,
} from '../../tenant/storefront-page.service';

const facts = {
  orgName: 'Patronato de la Feria',
  eventName: 'Feria de Puebla 2027',
  eventSlug: 'feria-puebla-2027',
  startsAt: '2027-04-22T16:00:00.000Z',
  endsAt: '2027-05-10T05:59:00.000Z',
  timezone: 'America/Mexico_City',
  venue: {
    name: 'Centro Expositor',
    city: 'Puebla',
    state: 'Puebla',
    address: 'Los Fuertes',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Centro',
  },
  offers: [{ zone: 'General', name: 'Entrada General', price: 50, description: null, available: true }],
};

const usage = (over: Partial<LlmUsage> = {}): LlmUsage => ({
  model: 'claude-opus-5-5',
  inputTokens: 1000,
  outputTokens: 1000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  webSearches: 0,
  ...over,
});

function goodPage() {
  return {
    theme: { fontPair: 'festiva', surface: 'claro' },
    hero: {
      kicker: 'Edición 2027',
      titleLight: 'La fiesta más grande',
      titleBold: 'de Puebla',
      intro: 'Dieciocho días de música, juegos y mole en Los Fuertes.',
      secondaryLabel: 'Ver atracciones',
      secondaryTarget: 'atracciones',
      image: { asset: 'cover', alt: 'Cartel de la feria' },
    },
    sections: [
      // Mínimo 5 secciones (13-12-2026: una página de 4 se ve pobre junto a la Feria).
      {
        type: 'stats',
        id: 'cifras',
        items: [
          { value: '+2 M', label: 'visitantes' },
          { value: '18', label: 'días' },
          { value: '+300', label: 'artistas' },
        ],
        note: 'Cifras de la edición 2026',
      },
      {
        type: 'highlights',
        id: 'atracciones',
        navLabel: 'Atracciones',
        title: 'Ciudad de fiesta',
        lead: 'Escenarios y cocinas por dieciocho días.',
        items: [
          { icon: 'mic', name: 'Teatro del Pueblo', blurb: 'Conciertos cada noche.' },
          { icon: 'ferris', name: 'Juegos', blurb: 'Rueda de la fortuna.' },
          { icon: 'food', name: 'Cocina', blurb: 'Mole poblano y cemitas.' },
        ],
      },
      // Sin fotos del cliente la página necesita una sección con ilustración (regla `pagina-pobre`).
      {
        type: 'feature',
        id: 'noches',
        variant: 'a',
        navLabel: '',
        title: 'Noches de palenque',
        accent: 'palenque',
        lead: '',
        flip: false,
        image: null,
        facts: [
          { icon: 'clock', text: 'Desde las 21:00' },
          { icon: 'ticket', text: 'Boleto aparte' },
        ],
      },
      { type: 'tickets', id: 'boletos', navLabel: 'Boletos', title: 'Tu entrada', perks: ['Teatro incluido'], upcoming: [] },
      {
        type: 'arrive',
        id: 'llegar',
        navLabel: 'Cómo llegar',
        title: 'Cómo llegar',
        image: null,
        hours: '10:00 a 2:00',
        transport: 'Rutas y taxis',
        faq: [],
        notice: 'Compra solo aquí.',
      },
      { type: 'final', id: 'cierre', title: 'Nos vemos en la feria' },
    ],
    seo: { title: 'Feria de Puebla 2027', description: 'Boletos oficiales.' },
    sources: [],
    pending: [],
  };
}

/** Base en memoria: guarda el estado de la página como lo haría `settings.storefrontPage`. */
function fakePages(state: StorefrontPageState = emptyPageState()) {
  let current = state;
  return {
    get current() {
      return current;
    },
    state: jest.fn(async () => ({ state: readPageState({ storefrontPage: current }), bannerUrl: '/api/v1/tenant/assets/org12345/cover-0123456789abcdef.png', name: 'Feria' })),
    update: jest.fn(async (_org: string, mutate: (s: StorefrontPageState) => void) => {
      const s = readPageState({ storefrontPage: JSON.parse(JSON.stringify(current)) });
      mutate(s);
      current = s;
      return s;
    }),
    facts: jest.fn(async () => facts),
    asegurarLogotipo: jest.fn(async () => null),
  };
}

function service(llm: Record<string, jest.Mock>, pages = fakePages()) {
  // El cliente ya tiene evento: el estudio no crea uno desde el pedido (eso se prueba en event-draft.spec).
  const prisma = { tenantTheme: { findFirst: jest.fn(async () => ({ logoUrl: null })) }, event: { count: jest.fn(async () => 1) } };
  const assets = {
    read: jest.fn(async () => ({ bytes: Buffer.from('png'), type: 'image/png' })),
    save: jest.fn(async () => ({ kind: 'photo', url: '/api/v1/tenant/assets/org12345/photo-0123456789abcdef.webp', bytes: 3 })),
  };
  const llmClient = {
    isConfigured: () => true,
    status: () => ({ configured: true, model: 'claude-opus-5-5', gateway: null }),
    ...llm,
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const svc = new PageStudioService(prisma as any, llmClient as any, pages as any, assets as any);
  return { svc, pages, assets, llmClient };
}

/** Espera a que termine el trabajo en segundo plano (leer el arte abre la imagen de verdad), con tope de 4 s. */
async function settle(pages: { current: { job: { status: string } | null } }) {
  const tope = Date.now() + 4000;
  do await new Promise((r) => setTimeout(r, 5));
  while (pages.current.job?.status === 'running' && Date.now() < tope);
}

describe('estudio de páginas: utilidades', () => {
  it('readableText quita scripts, menús y repetidos, y recorta', () => {
    const html =
      '<html><head><title>Feria 2027</title><meta name="description" content="La fiesta"></head><body>' +
      '<nav>Inicio Boletos</nav><script>alert(1)</script><h1>Teatro del Pueblo</h1><p>Conciertos cada noche</p>' +
      '<p>Conciertos cada noche</p><footer>Aviso legal</footer></body></html>';
    const text = readableText(html);
    expect(text).toContain('Feria 2027');
    expect(text).toContain('Teatro del Pueblo');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('Aviso legal');
    expect(text.match(/Conciertos cada noche/g)).toHaveLength(1);
    expect(readableText(`<p>${'a '.repeat(10000)}</p>`, 500).length).toBeLessThanOrEqual(500);
  });

  it('factsBrief da los datos de la base sin precios (los pinta la tienda)', () => {
    const brief = factsBrief(facts);
    expect(brief).toContain('2027-04-22 a 2027-05-09 (18 días)');
    expect(brief).toContain('Centro Expositor');
    expect(brief).not.toMatch(/\$\s?50/);
  });

  it('el costo cuenta caché a 10 % y búsquedas a US$0.01', () => {
    expect(usageCostUsd(usage({ inputTokens: 1_000_000, outputTokens: 0 }))).toBe(4);
    expect(usageCostUsd(usage({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000 }))).toBe(0.4);
    expect(usageCostUsd(usage({ inputTokens: 0, outputTokens: 0, webSearches: 3 }))).toBe(0.03);
  });

  it('el system prompt lleva las reglas del capataz y es estable (para la caché)', () => {
    expect(PAGE_SYSTEM_PROMPT).toContain(`≤ ${PAGE_LIMITS.pageWords} palabras`);
    expect(PAGE_SYSTEM_PROMPT).toContain('NO escribas precios');
    expect(PAGE_SYSTEM_PROMPT).not.toMatch(/\d{4}-\d{2}-\d{2}T/); // sin fechas que cambien
  });

  it('un trabajo viejo que quedó «corriendo» se marca como error', () => {
    const s = readPageState({
      storefrontPage: { job: { status: 'running', kind: 'generate', startedAt: '2020-01-01T00:00:00Z', finishedAt: null, error: null } },
    });
    expect(s.job?.status).toBe('error');
    expect(s.previewToken.length).toBeGreaterThanOrEqual(16);
  });
});

/** Contenido de las rutas, como lo devuelve la segunda llamada (14-12-2026). */
function goodInfo() {
  return {
    about: ['La feria reúne música, juegos y comida durante tres semanas en Puebla.', 'Cada día hay un programa distinto para toda la familia.'],
    audience: 'Familias y grupos de amigos.',
    program: [{ time: 'Al llegar', title: 'Puertas abiertas', detail: 'Entra con tu código QR.' }],
    transport: [{ title: 'En auto', detail: 'Hay estacionamiento en el recinto.' }],
    rules: ['Cada boleto vale para un solo día.'],
    faq: Array.from({ length: 6 }, (_, j) => ({ q: `¿Pregunta de la feria número ${j + 1}?`, a: 'Sí, así es.' })),
    stats: [],
    host: '',
    services: [],
  };
}

/** IA de prueba: la ficha sale de `page` (en orden) y las rutas, de `goodInfo`. */
function fakeAi(...pages: unknown[]) {
  let n = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jest.fn(async (req: { proceso: string; [campo: string]: any }) =>
    req.proceso.startsWith('ebt-pagina-rutas')
      ? { data: { info: goodInfo() }, usage: usage() }
      : { data: pages[Math.min(n++, pages.length - 1)], usage: usage({ inputTokens: 9000, outputTokens: 6000 }) },
  );
}

describe('estudio de páginas: flujo', () => {
  it('genera, guarda el borrador con costo y no publica solo', async () => {
    const jsonWithUsage = fakeAi(goodPage());
    const { svc, pages } = service({ jsonWithUsage, researchText: jest.fn() });
    await svc.startGenerate('org12345', { instructions: 'Familiar', links: [], research: false }, 'u1');
    await settle(pages);
    expect(pages.current.job?.status).toBe('done');
    expect(pages.current.draft?.page.hero.titleBold).toBe('de Puebla');
    expect(pages.current.draft?.page.info?.about).toHaveLength(2);
    expect(pages.current.published).toBeNull();
    expect(pages.current.draft?.usage?.usd).toBeCloseTo((9000 * 4 + 6000 * 20 + 1000 * 4 + 1000 * 20) / 1e6, 4);
    // Dos llamadas: la ficha (limpia, sin corrección) y las rutas con su propio esquema chico.
    expect(jsonWithUsage).toHaveBeenCalledTimes(2);
    expect(jsonWithUsage.mock.calls[1][0].proceso).toBe('ebt-pagina-rutas');
    expect(JSON.stringify(jsonWithUsage.mock.calls[0][0].schema)).not.toContain('"info"');
    const req = jsonWithUsage.mock.calls[0][0];
    expect(req.cacheSystem).toBe(true);
    expect(req.effort).toBe('high');
    // El modelo más barato que pasa el eval (la plantilla pone el diseño).
    expect(req.model).toBe('claude-haiku-5-5');
    expect(req.labeledImages.map((i: { label: string }) => i.label)).toEqual(['cover']);
  });

  it('si el capataz encuentra algo, corrige una sola vez con esfuerzo bajo', async () => {
    const bad = goodPage();
    bad.hero.intro = 'Boletos desde $50 para toda la familia.';
    const jsonWithUsage = fakeAi(bad, goodPage());
    const { svc, pages } = service({ jsonWithUsage, researchText: jest.fn() });
    await svc.startGenerate('org12345', {}, null);
    await settle(pages);
    expect(jsonWithUsage).toHaveBeenCalledTimes(3);
    expect(jsonWithUsage.mock.calls[1][0].effort).toBe('low');
    expect(jsonWithUsage.mock.calls[1][0].user).toContain('precio-inventado');
    expect(pages.current.draft?.warnings).toEqual([]);
  });

  it('si la IA se queda sin espacio, repite pensando menos y cobra las dos', async () => {
    const ok = fakeAi(goodPage());
    let primera = true;
    const jsonWithUsage = jest.fn(async (req: { proceso: string; effort?: string }) => {
      if (primera) {
        primera = false;
        throw new LlmIncompleteError(usage({ inputTokens: 9000, outputTokens: 16000 }));
      }
      return ok(req);
    });
    const { svc, pages } = service({ jsonWithUsage, researchText: jest.fn() });
    await svc.startGenerate('org12345', {}, null);
    await settle(pages);
    expect(jsonWithUsage.mock.calls.slice(0, 2).map(([r]) => r.effort)).toEqual(['high', 'medium']);
    expect(pages.current.draft?.page.hero.titleBold).toBe('de Puebla');
    expect(pages.current.draft?.usage?.outputTokens).toBe(16000 + 6000 + 1000);
  });

  it('la investigación web es opcional y si falla sigue con lo demás', async () => {
    const jsonWithUsage = fakeAi(goodPage());
    const researchText = jest.fn(async () => {
      throw new Error('sin búsqueda');
    });
    const { svc, pages } = service({ jsonWithUsage, researchText });
    await svc.startGenerate('org12345', { research: true }, null);
    await settle(pages);
    expect(researchText).toHaveBeenCalledTimes(1);
    expect(pages.current.job?.status).toBe('done');
    expect(pages.current.draft?.page.pending.join(' ')).toContain('Búsqueda en internet no disponible');
  });

  it('editar manda la ficha actual, publicar copia el borrador y regresar no gasta IA', async () => {
    const edited = goodPage();
    edited.hero.titleBold = 'de todo Puebla';
    const jsonWithUsage = fakeAi(goodPage(), edited);
    const { svc, pages } = service({ jsonWithUsage, researchText: jest.fn() });
    await svc.startGenerate('org12345', {}, null);
    await settle(pages);
    const firstId = pages.current.draft!.id;
    await svc.publish('org12345', 'u1');
    expect(pages.current.published?.id).toBe(firstId);
    expect(pages.asegurarLogotipo).toHaveBeenCalledWith('org12345');

    await svc.startEdit('org12345', 'Cambia el título', null);
    await settle(pages);
    const editCall = jsonWithUsage.mock.calls.find((c) => c[0].proceso === 'ebt-pagina-edita')![0];
    expect(editCall.user).toContain('<ficha_actual>');
    expect(editCall.effort).toBe('medium');
    // Las rutas se revisan con la ficha y el cambio pedido; el contenido de antes sigue si no se pidió cambiarlo.
    expect(jsonWithUsage.mock.calls.at(-1)[0].proceso).toBe('ebt-pagina-rutas-edita');
    expect(pages.current.draft?.page.info?.faq).toHaveLength(6);
    expect(pages.current.draft?.page.hero.titleBold).toBe('de todo Puebla');
    expect(pages.current.published?.page.hero.titleBold).toBe('de Puebla'); // lo público no cambia hasta publicar
    expect(pages.current.history[0].id).toBe(firstId);

    const calls = jsonWithUsage.mock.calls.length;
    await svc.restore('org12345', firstId, null);
    expect(jsonWithUsage.mock.calls.length).toBe(calls);
    expect(pages.current.draft?.page.hero.titleBold).toBe('de Puebla');
    expect(pages.current.draft?.kind).toBe('restore');
  });

  it('un error de la IA queda en el estado y no deja el trabajo colgado', async () => {
    const jsonWithUsage = jest.fn(async (): Promise<unknown> => {
      throw new Error('La IA llegó a su límite');
    });
    const { svc, pages } = service({ jsonWithUsage, researchText: jest.fn() });
    await svc.startGenerate('org12345', {}, null);
    await settle(pages);
    expect(pages.current.job?.status).toBe('error');
    expect(pages.current.job?.error).toContain('límite');
    // Se puede volver a intentar.
    jsonWithUsage.mockImplementation(async () => ({ data: goodPage(), usage: usage() }));
    await svc.startGenerate('org12345', {}, null);
    await settle(pages);
    expect(pages.current.job?.status).toBe('done');
  });

  it('subir o quitar fotos no cambia la página publicada y el borrador sigue a sus fotos', async () => {
    const { svc, pages } = service({ jsonWithUsage: jest.fn(), researchText: jest.fn() });
    const foto = (url: string) => ({ url, addedAt: '' });
    const page = goodPage();
    page.hero.image = { asset: 'photo:1', alt: 'Escenario' };
    const v = { id: 'v1', page, createdAt: '', by: null, kind: 'generate' as const, note: '', usage: null, warnings: [] };
    pages.current.photos = [foto('/a'), foto('/b')];
    pages.current.draft = structuredClone(v) as NonNullable<StorefrontPageState['draft']>;
    pages.current.published = { ...structuredClone(v), publishedAt: '' } as NonNullable<StorefrontPageState['published']>;

    await svc.addPhoto('org12345', 'data:image/webp;base64,AAAA');
    expect(pages.current.photos).toHaveLength(3);
    expect(pages.current.published?.photos?.map((p) => p.url)).toEqual(['/a', '/b']);

    await svc.removePhoto('org12345', 0);
    expect(pages.current.draft?.page.hero.image?.asset).toBe('photo:0');
    expect(pages.current.published?.page.hero.image?.asset).toBe('photo:1');
    await svc.removePhoto('org12345', 0);
    expect(pages.current.draft?.page.hero.image).toBeNull();

    await svc.publish('org12345', null);
    expect(pages.current.published?.photos).toHaveLength(1);
  });

  it('fotos: máximo 12 y quedan como photo:N', async () => {
    const { svc, pages } = service({ jsonWithUsage: jest.fn(), researchText: jest.fn() });
    const view = await svc.addPhoto('org12345', 'data:image/webp;base64,AAAA');
    expect(pages.current.photos).toHaveLength(1);
    expect(Object.keys(view.assets)).toEqual(['cover', 'photo:0']);
  });
});
