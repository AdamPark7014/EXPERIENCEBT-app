/**
 * Ficha de la página de venta de un evento (13-12-2026).
 *
 * La IA del estudio no escribe código ni HTML: llena esta ficha y la tienda
 * (`apps/web/components/auto/`) la dibuja con secciones fijas que ya pasaron el
 * capataz. Aquí viven:
 *
 *  - los tipos de la ficha,
 *  - el esquema JSON que se le da a la IA (structured outputs),
 *  - el validador del servidor, que aplica las reglas del capataz para páginas
 *    públicas (`C:\dev\scripts\ai-os\CAPATAZ-DISENO.md` §2k criterio visual,
 *    §2h anti-genérico, §2j marca, §4 rigor fino) y corrige lo que se puede
 *    corregir sin inventar,
 *  - los colores de la página con contraste garantizado (WCAG 4.5:1).
 *
 * Precios, fechas, sede y boletos NUNCA salen de la ficha: los pone la base.
 */

import { etiquetarBeneficio, limpiarInfo, momentoCorto, sinColgar, sinDato, sinFuente, sinRelleno } from './ficha-limpia';
import { mismaPregunta } from './secciones-repetidas';

export const STOREFRONT_PAGE_VERSION = 1 as const;

/** Íconos de línea que la tienda sabe dibujar. La IA solo puede elegir de aquí. */
export const AUTO_ICONS = [
  'mic',
  'music',
  'ticket',
  'seat',
  'qr',
  'clock',
  'calendar',
  'pin',
  'bus',
  'car',
  'parking',
  'shield',
  'star',
  'food',
  'drink',
  'family',
  'kids',
  'ferris',
  'flame',
  'camera',
  'gift',
  'heart',
  'sparkle',
  'trophy',
  'mask',
  'accessible',
  'info',
  'pet',
  'leaf',
  'store',
] as const;
export type AutoIcon = (typeof AUTO_ICONS)[number];

/** Pares tipográficos curados (ninguno es Inter/Roboto/Arial: regla `fuente-generica`). */
export const AUTO_FONT_PAIRS = ['festiva', 'elegante', 'moderna', 'urbana', 'editorial'] as const;
export type AutoFontPair = (typeof AUTO_FONT_PAIRS)[number];

/** Superficie de la página: claro (día) u oscuro (noche, conciertos). */
export const AUTO_SURFACES = ['claro', 'oscuro'] as const;
export type AutoSurface = (typeof AUTO_SURFACES)[number];

/**
 * Forma de la portada (13-12-2026, Adam: «que todas las páginas sean medio distintas»):
 * dividida (cartel a un lado, como la Feria), foto a todo lo ancho con el título en una
 * tarjeta, o cartel al centro sobre el motivo.
 */
export const AUTO_HERO_STYLES = ['dividida', 'foto', 'cartel'] as const;
export type AutoHeroStyle = (typeof AUTO_HERO_STYLES)[number];

/** Adorno de la página con los colores de la marca (como el papel picado de la Feria). */
export const AUTO_MOTIFS = ['papel-picado', 'confeti', 'rayos', 'ondas', 'estrellas', 'ninguno'] as const;
export type AutoMotif = (typeof AUTO_MOTIFS)[number];

/**
 * Escena ilustrada: el dibujo propio de la tienda según el tipo de evento. Sale en el cartel y en
 * las secciones sin foto, con los colores de la marca (Adam, 14-12-2026: sin fotos la página se
 * veía pobre). La IA solo elige la escena; el dibujo es código.
 */
export const AUTO_SCENES = ['circo', 'concierto', 'teatro', 'feria', 'deporte', 'gala', 'sabor', 'charla', 'fiesta'] as const;
export type AutoScene = (typeof AUTO_SCENES)[number];

const SCENE_WORDS: Array<[AutoScene, RegExp]> = [
  ['feria', /feria|kermés|kermes|juegos mecánicos|expo ganadera|fiestas patronales|carnaval/i],
  ['circo', /payas|circo|malabar|mago\b|magia|infantil|niñ[oa]s|títere|titere|globos/i],
  ['teatro', /teatro|obra\b|monólogo|monologo|stand ?up|comedia|ballet|danza|ópera|opera|musical\b|recital/i],
  [
    'deporte',
    /torneo|partido|carrera|maratón|maraton|lucha libre|box\b|boxeo|fútbol|futbol|béisbol|beisbol|basquet|copa\b|liga\b|rodeo|jaripeo|charreada/i,
  ],
  ['gala', /gala|cena|boda|graduación|graduacion|vino|cata\b|brindis|año nuevo|coctel|cóctel|premiación|premiacion/i],
  ['sabor', /gastron|comida|taco|mole|cerveza|mezcal|café|cafe\b|food|sabor|cocina|parrilla|degustación|degustacion/i],
  ['charla', /conferencia|congreso|foro\b|summit|taller|curso|seminario|expo\b|convención|convencion|charla|tech|hackat/i],
  ['concierto', /concierto|festival|banda|rock|dj\b|reguet|cumbia|norteñ|electr|música|musica|tour\b|gira\b|rap\b|sonidero|baile/i],
];

// Solo palabras completas por la izquierda: «escenario» trae «cena» y mandaba los conciertos a la escena de gala.
const SCENE_RES = SCENE_WORDS.map(([scene, re]) => [scene, new RegExp(`(?<!\\p{L})(?:${re.source})`, 'giu')] as const);

/**
 * Escena según lo que dice el evento; «fiesta» si nada coincide. El nombre pesa más que el texto de apoyo:
 * un festival que además recibe niños sigue siendo un concierto, no un circo. La sede solo desempata cuando el evento no
 * dice nada: lo que se da en un teatro es teatro. Un estadio o un foro no dicen qué hay adentro.
 */
export function inferScene(name: string, detail = '', sede = ''): AutoScene {
  let best: AutoScene = /(?<!\p{L})(?:teatro|[oó]pera)(?!\p{L})/iu.test(sede) ? 'teatro' : 'fiesta';
  let top = 0;
  for (const [scene, re] of SCENE_RES) {
    const score = (name.match(re)?.length ?? 0) * 4 + (detail.match(re)?.length ?? 0);
    if (score > top) [best, top] = [scene, score];
  }
  return best;
}

/** Variante de diseño de una sección (para que dos páginas no salgan iguales). */
export const AUTO_VARIANTS = ['a', 'b'] as const;
export type AutoVariant = (typeof AUTO_VARIANTS)[number];

/** Referencia a una imagen ya subida al servidor (`cover` o `photo:<n>`). Nunca una URL libre. */
export type PageImageRef = { asset: string; alt: string };

export type PageHero = {
  /** Línea chica arriba del título (ej. «Edición 2027»). Sin fecha: la fecha la pone la base. */
  kicker: string;
  /** Primera parte del título, ligera. */
  titleLight: string;
  /** Segunda parte del título, fuerte. */
  titleBold: string;
  intro: string;
  /** Botón secundario («Ver cartelera»); el principal siempre lleva a /boletos con el precio real. */
  secondaryLabel: string;
  /** `id` de la sección a la que lleva el botón secundario. */
  secondaryTarget: string;
  image: PageImageRef | null;
};

export type StatsSection = {
  type: 'stats';
  id: string;
  items: { value: string; label: string }[];
  /** De dónde salen las cifras («Cifras de la edición 2026»). */
  note: string;
};

export type HighlightsSection = {
  type: 'highlights';
  id: string;
  /** a: mosaico de tarjetas (Feria); b: lista editorial numerada con foto. */
  variant: AutoVariant;
  image: PageImageRef | null;
  navLabel: string;
  title: string;
  lead: string;
  items: { icon: AutoIcon; name: string; blurb: string }[];
};

export type FeatureSection = {
  type: 'feature';
  id: string;
  navLabel: string;
  title: string;
  /** Palabra del título que va resaltada (debe aparecer en `title`), o vacío. */
  accent: string;
  image: PageImageRef | null;
  facts: { icon: AutoIcon; text: string }[];
  flip: boolean;
  /** a: foto y datos lado a lado; b: foto a todo lo ancho con los datos en una tarjeta encima. */
  variant: AutoVariant;
};

export type ScheduleSection = {
  type: 'schedule';
  id: string;
  navLabel: string;
  title: string;
  note: string;
  /** Rótulo por día (artista, función). Los días los pone la base; aquí solo se nombran. */
  entries: { date: string; label: string }[];
};

export type TicketsSection = {
  type: 'tickets';
  id: string;
  navLabel: string;
  title: string;
  /** Lo que incluye la entrada principal (sin precios). */
  perks: string[];
  /** Productos que vienen después (sin precio ni fecha inventada). */
  upcoming: { name: string; blurb: string; tag: string }[];
};

export type ArriveSection = {
  type: 'arrive';
  id: string;
  navLabel: string;
  title: string;
  image: PageImageRef | null;
  hours: string;
  transport: string;
  faq: { q: string; a: string }[];
  notice: string;
};

export type FinalSection = { type: 'final'; id: string; title: string };

/** Cartel de artistas: los primeros dos van en grande (estelares), el resto en renglones. */
export type LineupSection = {
  type: 'lineup';
  id: string;
  navLabel: string;
  title: string;
  note: string;
  /** `date` AAAA-MM-DD dentro del evento o vacío. */
  entries: { date: string; label: string }[];
};

/** Mosaico con las fotos del evento (las que la portada y los destacados no usan). */
export type GallerySection = {
  type: 'gallery';
  id: string;
  navLabel: string;
  title: string;
  lead: string;
};

/** Foto a todo lo ancho con una frase grande (respiro visual entre secciones). */
export type BandSection = {
  type: 'band';
  id: string;
  title: string;
  lead: string;
  image: PageImageRef | null;
};

/** Cinta en movimiento con palabras (artistas, atracciones). */
export type MarqueeSection = { type: 'marquee'; id: string; words: string[] };

export type PageSection =
  | StatsSection
  | HighlightsSection
  | FeatureSection
  | ScheduleSection
  | TicketsSection
  | ArriveSection
  | FinalSection
  | LineupSection
  | GallerySection
  | BandSection
  | MarqueeSection;

/**
 * Contenido de las rutas del sitio del evento (Adam, 14-12-2026: «no debe ser una landing page…
 * multi ruta»). La portada resume; «El evento», «Cómo llegar» y «Preguntas» cuentan lo demás.
 */
export type PageInfo = {
  /** Portada, «De qué se trata»: 2 o 3 párrafos cortos. Las fichas de antes no lo traen. */
  story?: string[];
  /** «El evento»: qué es, en 1 a 3 párrafos. */
  about: string[];
  /** Para quién es (edades, tipo de público), una frase. */
  audience: string;
  /** Cómo transcurre: momentos del evento en orden. */
  program: { time: string; title: string; detail: string }[];
  /** «Cómo llegar»: opciones para llegar (auto, transporte público, taxi, estacionamiento). */
  transport: { title: string; detail: string }[];
  /** Reglas de acceso: qué sí y qué no. */
  rules: string[];
  /** Preguntas del evento, además de las de la portada. */
  faq: { q: string; a: string }[];
  /** Cifras del evento para la franja «En números» («60 min» / «de show»). Solo datos ciertos. */
  stats: { value: string; label: string }[];
  /** Quién lo presenta: un párrafo sobre la compañía, el artista o el organizador. Vacío si no se sabe. */
  host: string;
  /** Servicios de la sede que constan (baños, accesibilidad, comida, guardarropa). */
  services: { title: string; detail: string }[];
};

export const EMPTY_PAGE_INFO: PageInfo = {
  story: [],
  about: [],
  audience: '',
  program: [],
  transport: [],
  rules: [],
  faq: [],
  stats: [],
  host: '',
  services: [],
};

export type StorefrontPage = {
  version: typeof STOREFRONT_PAGE_VERSION;
  theme: { fontPair: AutoFontPair; surface: AutoSurface; hero: AutoHeroStyle; motif: AutoMotif; scene?: AutoScene };
  hero: PageHero;
  sections: PageSection[];
  /** Contenido de las rutas (opcional: las páginas de antes no lo traen y sus rutas salen con lo básico). */
  info?: PageInfo;
  seo: { title: string; description: string };
  /** Páginas de donde salieron los datos públicos (para que Adam los revise). */
  sources: string[];
  /** Lo que hay que confirmar con el cliente antes de publicar (no se muestra en la página). */
  pending: string[];
};

/** Datos reales de la base que la página muestra (la IA no los escribe). */
export type StorefrontEventFacts = {
  orgName: string;
  eventName: string;
  eventSlug: string | null;
  startsAt: string | null;
  endsAt: string | null;
  timezone: string;
  /** Horas de inicio de cada función (HH:MM, hora de México); vacío si no se sabe. */
  showtimes?: string[];
  venue: { name: string; city: string; state: string; address: string; mapsUrl: string } | null;
  offers: { zone: string; name: string; price: number; description: string | null; available: boolean }[];
};

// ---------------------------------------------------------------- límites del capataz

/**
 * Reglas del capataz para páginas públicas traducidas a la ficha. Los números
 * salen de `CAPATAZ-DISENO.md` (§2k y §4) y de la portada de la Feria que sacó
 * 10/10 (`apps/web/components/feria/FeriaHome.tsx`).
 */
export const PAGE_LIMITS = {
  /** §2k-9 escaparate: titular fuerte y corto. */
  heroTitleWords: 9,
  heroIntroWords: 32,
  kickerWords: 5,
  /** §4 botones cortos, en minúsculas de oración. */
  ctaWords: 4,
  navLabelWords: 3,
  navLinksMax: 5,
  titleWords: 7,
  leadWords: 30,
  /** §2k-3 tarjeta habladora: > 25 palabras. Se deja margen. */
  cardWords: 22,
  factWords: 7,
  /** Horario y transporte de «Cómo llegar»: una frase completa (con 7 palabras quedaba cortada a media idea). */
  arriveLineWords: 14,
  /** Preguntas de la portada: van plegadas, así que solo se ve la pregunta (Adam, 25-12-2026: «muy poco contenido»). */
  faqMax: 8,
  faqQuestionWords: 12,
  faqAnswerWords: 40,
  noticeWords: 35,
  perkWords: 8,
  /** Con varios boletos se comparan lado a lado: cada uno trae lo suyo. */
  perksMax: 8,
  upcomingMax: 3,
  /**
   * §2k-1: el capataz admite 700 palabras A LA VISTA (sin menú ni pie). Aquí cuentan las de la ficha que se ven (las
   * respuestas van plegadas); el resto lo usan «De qué se trata», los boletos comparados y los pasos, que arma la tienda.
   */
  pageWords: 460,
  /** §2k-1: sección de más de 90 palabras sin visual. */
  sectionWordsNoVisual: 90,
  altWords: 18,
  statsCounts: [3, 4] as readonly number[],
  /** §2f tarjeta-huérfana: 3, 4 o 6 nunca dejan una sola en el renglón. */
  highlightsCounts: [3, 4, 6] as readonly number[],
  factsMin: 2,
  factsMax: 4,
  sectionsMin: 5,
  /** Sin fotos del cliente se pide más contenido: la página no puede quedar en cuatro bloques. */
  sectionsMinNoPhotos: 6,
  /** Rutas del sitio: contenido mínimo para que «El evento», «Cómo llegar» y «Preguntas» no queden vacías. */
  aboutMin: 2,
  aboutMax: 4,
  /** «De qué se trata» de la portada: párrafos propios, distintos de los de «El evento». */
  storyMin: 2,
  storyMax: 3,
  storyWords: 40,
  /** Con su rótulo «Para quién» la tarjeta queda en 25. */
  audienceWords: 23,
  aboutWords: 65,
  programMax: 8,
  transportMax: 4,
  rulesMax: 8,
  infoFaqMin: 5,
  infoFaqMax: 10,
  sectionsMax: 11,
  /**
   * §2k pagina-larga: máximo 8 pantallas en el teléfono más chico que revisa el capataz (360×780).
   * A 360 px la página mide casi lo mismo que a 390, pero cada pantalla es más baja.
   */
  phoneScreensMax: 8,
  phoneScreenPx: 780,
  lineupMin: 3,
  lineupMax: 24,
  marqueeMin: 4,
  marqueeMax: 12,
  galleryPhotosMin: 3,
  seoTitleChars: 60,
  seoDescriptionChars: 155,
  statValueChars: 7,
  statLabelWords: 3,
  /** §2k-8 secciones repetidas: comparten > 60 % de palabras clave. */
  repeatedOverlap: 0.6,
} as const;

// ---------------------------------------------------------------- esquema para la IA

const str = (description: string) => ({ type: 'string', description });
const S = { type: 'string' };
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
// La gramática de structured outputs tiene tope de tamaño (13-12-2026: «compiled grammar is too
// large» con el enum de íconos y el anyOf de imagen repetidos dentro de la unión de secciones).
// Por eso imagen e ícono van como texto libre: el validador ya quita imágenes que no existen (o
// vacías) y cambia un ícono desconocido por «star».
const imageRef = {
  type: 'object',
  additionalProperties: false,
  required: ['asset', 'alt'],
  properties: {
    asset: str('"cover", "photo:N" o vacío. Nunca una URL.'),
    alt: str('Qué se ve (reglas en las instrucciones); vacío sin imagen.'),
  },
};
const iconEnum = str('Ícono de la lista de las instrucciones, o vacío.');
const navLabel = str('Texto del menú, 1 a 3 palabras. Vacío si no va en el menú.');

/**
 * Contenido de las rutas interiores («El evento», «Cómo llegar», «Preguntas»), en una llamada aparte:
 * junto con la ficha, la gramática de structured outputs pasó el tope de la Puerta IA (14-12-2026, 400
 * «compiled grammar is too large»). Descripciones mínimas: los límites van en las instrucciones.
 */
export const STOREFRONT_INFO_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['info'],
  properties: {
    info: {
      type: 'object',
      additionalProperties: false,
      required: ['story', 'about', 'audience', 'program', 'transport', 'rules', 'faq', 'stats', 'host', 'services'],
      properties: {
        story: { type: 'array', items: S },
        about: { type: 'array', items: S },
        audience: S,
        program: { type: 'array', items: obj({ time: S, title: S, detail: S }) },
        transport: { type: 'array', items: obj({ title: S, detail: S }) },
        rules: { type: 'array', items: S },
        faq: { type: 'array', items: obj({ q: S, a: S }) },
        stats: { type: 'array', items: obj({ value: S, label: S }) },
        host: S,
        services: { type: 'array', items: obj({ title: S, detail: S }) },
      },
    },
  },
};

/** Esquema de structured outputs (sin restricciones numéricas: el validador las aplica). */
export const STOREFRONT_PAGE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['theme', 'hero', 'sections', 'seo', 'sources', 'pending'],
  properties: {
    theme: {
      type: 'object',
      additionalProperties: false,
      required: ['fontPair', 'surface', 'hero', 'motif', 'scene'],
      properties: {
        fontPair: { type: 'string', enum: [...AUTO_FONT_PAIRS] },
        surface: { type: 'string', enum: [...AUTO_SURFACES] },
        hero: { type: 'string', enum: [...AUTO_HERO_STYLES] },
        motif: { type: 'string', enum: [...AUTO_MOTIFS] },
        scene: { type: 'string', enum: [...AUTO_SCENES] },
      },
    },
    hero: {
      type: 'object',
      additionalProperties: false,
      required: ['kicker', 'titleLight', 'titleBold', 'intro', 'secondaryLabel', 'secondaryTarget', 'image'],
      properties: {
        kicker: str('Máximo 5 palabras, sin fecha.'),
        titleLight: str('Primera parte del título.'),
        titleBold: str('Segunda parte, la fuerte. Juntas máximo 9 palabras.'),
        intro: str('Máximo 32 palabras.'),
        secondaryLabel: str('Botón secundario, máximo 4 palabras, minúsculas de oración.'),
        secondaryTarget: str('id de la sección a la que lleva.'),
        image: imageRef,
      },
    },
    // Una sola forma de sección con todos los campos (los que su tipo no usa van vacíos): la unión
    // de 7 tipos rebasa el tope de gramática de structured outputs (probado 13-12-2026: con 5
    // tipos ya falla). El validador lee solo los campos de cada tipo.
    sections: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'type',
          'id',
          'variant',
          'navLabel',
          'title',
          'lead',
          'accent',
          'note',
          'image',
          'flip',
          'hours',
          'transport',
          'notice',
          'items',
          'facts',
          'entries',
          'perks',
          'upcoming',
          'faq',
        ],
        properties: {
          type: {
            type: 'string',
            enum: ['stats', 'highlights', 'feature', 'schedule', 'tickets', 'arrive', 'final', 'lineup', 'gallery', 'band', 'marquee'],
          },
          variant: { type: 'string', enum: [...AUTO_VARIANTS] },
          id: str('id en minúsculas con guiones, único (ej. "atracciones").'),
          navLabel,
          title: str('Máximo 7 palabras (final: cierre corto). stats: vacío.'),
          lead: str('Solo highlights: máximo 30 palabras. Otros: vacío.'),
          accent: str('Solo feature: una palabra del título que va resaltada, o vacío.'),
          note: str('stats: de dónde salen las cifras; schedule: una línea. Otros: vacío.'),
          image: imageRef,
          flip: { type: 'boolean' },
          hours: str('Solo arrive: horario de puertas, una frase completa de máximo 14 palabras, o vacío.'),
          transport: str('Solo arrive: cómo llegar, una frase completa de máximo 14 palabras, o vacío.'),
          notice: str('Solo arrive: aviso de compra segura, máximo 35 palabras.'),
          items: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['value', 'label', 'icon', 'name', 'blurb'],
              properties: {
                value: str('stats: cifra corta ("+2 M", "18").'),
                label: str('stats: 1 a 3 palabras.'),
                icon: iconEnum,
                name: str('highlights: 1 a 4 palabras.'),
                blurb: str('highlights: máximo 22 palabras.'),
              },
            },
          },
          facts: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['icon', 'text'],
              properties: { icon: iconEnum, text: str('feature: máximo 7 palabras.') },
            },
          },
          entries: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['date', 'label'],
              properties: {
                date: str('schedule/lineup: AAAA-MM-DD dentro de las fechas del evento (lineup: o vacío).'),
                label: str('schedule/lineup: artista o función, máximo 4 palabras.'),
              },
            },
          },
          perks: { type: 'array', items: str('tickets: qué incluye (máx. 8 palabras, sin precio); marquee: palabras de la cinta.') },
          upcoming: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'blurb', 'tag'],
              properties: {
                name: str('tickets: 1 a 3 palabras.'),
                blurb: str('tickets: máximo 22 palabras, sin precios.'),
                tag: str('tickets: etiqueta corta («Con la cartelera»).'),
              },
            },
          },
          faq: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['q', 'a'],
              properties: { q: str('arrive: máximo 12 palabras.'), a: str('arrive: máximo 40 palabras.') },
            },
          },
        },
      },
    },
    seo: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'description'],
      properties: {
        title: str('Máximo 60 caracteres.'),
        description: str('Máximo 155 caracteres.'),
      },
    },
    sources: { type: 'array', items: str('URL de donde salió un dato público.') },
    pending: { type: 'array', items: str('Dato que hay que confirmar con el cliente.') },
  },
};

// ---------------------------------------------------------------- validador

export type PageIssue = { path: string; rule: string; message: string };

export type ValidatePageContext = {
  /** Imágenes que existen: "cover", "photo:0", … */
  assets: string[];
  /** Con `offers`, un beneficio que nombra a un boleto queda etiquetado para salir solo en ese. */
  facts: Pick<StorefrontEventFacts, 'startsAt' | 'endsAt'> & Partial<Pick<StorefrontEventFacts, 'offers'>>;
  /** Todo lo que se le dio a la IA (base, indicaciones, páginas, notas). Sin esto no se revisa de dónde sale cada regla. */
  fuente?: string;
};

export type ValidatePageResult = {
  page: StorefrontPage;
  /** Lo que el validador no pudo arreglar solo (se le regresa a la IA una vez). */
  issues: PageIssue[];
  /** Lo que el validador arregló solo. */
  fixed: string[];
};

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;
const MONEY = /(?:\$\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:mxn|pesos|usd|dólares)\b)/i;
const FILLER = [
  /\bbienvenid[oa]s?\b/i,
  /\baqu[ií] puedes\b/i,
  /\blorem\b/i,
  /\bipsum\b/i,
  /\bpr[oó]ximamente m[aá]s\b/i,
  /\bno te lo pierdas\b/i,
  /\b(?:incre[ií]ble|inolvidable|[uú]nic[oa] en su tipo)\b/i,
];
/** Palabras vacías del inglés: un bloque con 2+ es texto en otro idioma (regla `idioma-mezclado`). */
const EN_STOP = new Set([
  'the',
  'and',
  'your',
  'with',
  'for',
  'you',
  'our',
  'get',
  'tickets',
  'now',
  'buy',
  'of',
  'to',
  'is',
  'are',
  'this',
  'at',
]);
const STOP_ES = new Set([
  'de',
  'la',
  'el',
  'los',
  'las',
  'y',
  'en',
  'un',
  'una',
  'con',
  'por',
  'para',
  'del',
  'al',
  'tu',
  'tus',
  'que',
  'se',
  'es',
  'a',
  'o',
  'su',
  'sus',
  'más',
  'lo',
  'como',
  'cada',
  'sin',
  'desde',
  'hasta',
]);

export function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

export function wordCount(text: string): number {
  return words(text).length;
}

function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(EMOJI, '').replace(/\s+/g, ' ').trim();
}

/** Corta en palabra completa y sin separadores colgando («… Boletos oficiales ·» → «… Boletos oficiales»). */
export function fitChars(text: string, max: number): string {
  let out = text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') : text;
  out = out.replace(/[\s·|\-–—,:;/]+$/u, '').trim();
  return out;
}

/**
 * Baja un texto a `max` palabras sin dejar una frase abierta: cierra en la última frase completa que quepa o, si no hay,
 * en la última coma que deje una idea entera. Si no hay dónde cerrar, regresa el texto COMPLETO: el validador le pide a
 * la IA que lo reescriba. Antes cortaba por número de palabras («Acceso con código QR, que entra una sola»).
 */
export function fitWords(text: string, max: number): string {
  const w = words(text);
  if (w.length <= max) return text;
  const head = w.slice(0, max).join(' ');
  const frase = finDeFrase(head);
  if (frase) return frase;
  for (const m of [...`${head} `.matchAll(/[,;:](?=\s)|\s[-–—](?=\s)/g)].reverse()) {
    if (m.index < head.length * 0.35) break;
    const parte = head.slice(0, m.index).trim();
    if (cierra(parte)) return parte;
  }
  return text;
}

/** Las frases completas que caben al inicio; '' si ninguna. */
function finDeFrase(head: string): string {
  const fin = [...`${head} `.matchAll(/[.!?](?=\s)/g)].at(-1)?.index ?? -1;
  return fin >= head.length * 0.4 ? head.slice(0, fin + 1) : '';
}

/** ¿Se entiende sola? Sin preposición al final, sin paréntesis o comillas abiertas y sin quedarse en la condición. */
function cierra(parte: string): boolean {
  const cuenta = (c: string) => parte.split(c).length;
  return (
    words(parte).length >= 2 &&
    sinColgar(parte) === parte &&
    cuenta('(') === cuenta(')') &&
    cuenta('«') === cuenta('»') &&
    !/^(?:si|cuando|aunque|para|al|desde|como|mientras|donde|después|despues|antes)\s/i.test(parte)
  );
}

/** Minúsculas de oración para botones y menú (regla de botones en sentence case). */
function sentenceCase(text: string): string {
  if (!text) return text;
  const lettersUpper = text.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length;
  const letters = text.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length;
  if (letters > 3 && lettersUpper / letters > 0.6) {
    const lower = text.toLocaleLowerCase('es-MX');
    return lower.charAt(0).toLocaleUpperCase('es-MX') + lower.slice(1);
  }
  return text.charAt(0).toLocaleUpperCase('es-MX') + text.slice(1);
}

function slugId(raw: string, fallback: string): string {
  const id = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return id || fallback;
}

function isEnglish(text: string): boolean {
  const hits = words(text.toLowerCase().replace(/[^a-záéíóúñ\s]/g, ' ')).filter((w) => EN_STOP.has(w));
  return hits.length >= 2;
}

function keywords(text: string): Set<string> {
  return new Set(
    words(
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9ñ\s]/g, ' '),
    ).filter((w) => w.length > 3 && !STOP_ES.has(w)),
  );
}

/** Todo el texto visible de una sección (para contar palabras y repeticiones). */
export function sectionText(s: PageSection): string {
  switch (s.type) {
    case 'stats':
      return [...s.items.flatMap((i) => [i.value, i.label]), s.note].join(' ');
    case 'highlights':
      return [s.title, s.lead, ...s.items.flatMap((i) => [i.name, i.blurb])].join(' ');
    case 'feature':
      return [s.title, ...s.facts.map((f) => f.text)].join(' ');
    case 'schedule':
      return [s.title, s.note, ...s.entries.map((e) => e.label)].join(' ');
    case 'tickets':
      return [s.title, ...s.perks, ...s.upcoming.flatMap((u) => [u.name, u.blurb, u.tag])].join(' ');
    case 'arrive':
      return [s.title, s.hours, s.transport, ...s.faq.flatMap((f) => [f.q, f.a]), s.notice].join(' ');
    case 'final':
      return s.title;
    case 'lineup':
      return [s.title, s.note, ...s.entries.map((e) => e.label)].join(' ');
    case 'gallery':
      return [s.title, s.lead].join(' ');
    case 'band':
      return [s.title, s.lead].join(' ');
    case 'marquee':
      return s.words.join(' ');
  }
}

/**
 * Fotos para la galería: las que no salen ya en otra parte de la página
 * (una galería que repite las fotos de arriba se ve pobre, no rica).
 */
export function galleryAssets(page: Pick<StorefrontPage, 'hero' | 'sections'>, assets: string[]): string[] {
  const used = new Set<string>();
  if (page.hero.image) used.add(page.hero.image.asset);
  for (const s of page.sections) {
    const img = (s as { image?: PageImageRef | null }).image;
    if (img) used.add(img.asset);
  }
  return assets.filter((a) => a.startsWith('photo:') && !used.has(a)).sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
}

/**
 * Alto aproximado de la página en un teléfono de 360 px, medido sobre el esqueleto (AutoHome) el 25-12-2026.
 * Sirve para que la IA no arme una página de más de 8 pantallas (regla `pagina-larga` del capataz).
 */
export function phoneHeight(sections: PageSection[], photoCount = 0): number {
  // Portada, menú y pie; «De qué se trata» y «Conoce más», que la tienda pone siempre.
  let h = 1180 + 560 + 380;
  if (!sections.some((s) => s.type === 'schedule')) h += 400; // funciones u horario
  // Lo que la tienda agrega sola con las fotos (AutoHome): mosaico «Así se vive», foto del boleto,
  // y fotos encimadas en el cierre. El mapa ya va contado en «Cómo llegar».
  if (photoCount >= 4 && !sections.some((s) => s.type === 'gallery')) h += 420;
  if (photoCount >= 2 && sections.some((s) => s.type === 'final')) h += 120;
  for (const s of sections) {
    switch (s.type) {
      case 'stats':
        h += 320;
        break;
      case 'highlights':
        h += 500; // las tarjetas se deslizan
        break;
      case 'feature':
        h += 510;
        break;
      case 'schedule':
        h += 450;
        break;
      case 'tickets':
        h += 510 + 320 + s.upcoming.length * 160; // boletos comparados y compra en pasos
        break;
      case 'arrive':
        h += 640 + (s.notice ? 90 : 0) + 160 + Math.max(6, s.faq.length) * 66; // con sus preguntas aparte
        break;
      case 'final':
        h += 350;
        break;
      case 'lineup':
        h += 400 + Math.ceil(Math.max(0, s.entries.length - 2) / 4) * 36;
        break;
      case 'gallery':
        h += 640;
        break;
      case 'band': // no se ve en el teléfono
        break;
      case 'marquee':
        h += 85;
        break;
    }
  }
  return h;
}

/**
 * Secciones de apoyo que en el teléfono no salen para que la página quepa en 8 pantallas (en computadora se ven todas). Los
 * boletos, cómo llegar, el cartel, el programa y las atracciones siempre salen; sin cartel, también un destacado.
 */
export function sobranEnTelefono(sections: readonly PageSection[], photoCount = 0): Set<string> {
  const fuera = new Set<string>();
  const budget = PAGE_LIMITS.phoneScreensMax * PAGE_LIMITS.phoneScreenPx;
  const conCartel = sections.some((s) => s.type === 'lineup');
  const quedan = () => sections.filter((s) => !fuera.has(s.id));
  for (const type of ['marquee', 'stats', 'gallery', 'feature'] as const) {
    while (phoneHeight(quedan(), photoCount) > budget) {
      const suyas = quedan().filter((s) => s.type === type);
      if (suyas.length <= (type === 'feature' && !conCartel ? 1 : 0)) break;
      fuera.add(suyas[suyas.length - 1].id);
    }
  }
  return fuera;
}

export function pageWordCount(page: StorefrontPage): number {
  const hero = [page.hero.kicker, page.hero.titleLight, page.hero.titleBold, page.hero.intro, page.hero.secondaryLabel];
  // Las respuestas van plegadas: a la vista solo está la pregunta.
  const aLaVista = (s: PageSection) => sectionText(s.type === 'arrive' ? { ...s, faq: s.faq.map((f) => ({ q: f.q, a: '' })) } : s);
  return wordCount([...hero, ...page.sections.map(aLaVista)].join(' '));
}

/**
 * Limpia y valida la ficha que devolvió la IA. Lo mecánico se arregla solo
 * (emojis, mayúsculas, ids, conteos de tarjetas, largos); lo que pide criterio
 * (texto en inglés, precios inventados, páginas largas, secciones repetidas)
 * vuelve como `issues` para una sola ronda de corrección.
 */
export function validateStorefrontPage(raw: unknown, ctx: ValidatePageContext): ValidatePageResult {
  const issues: PageIssue[] = [];
  const fixed: string[] = [];
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const L = PAGE_LIMITS;
  const offerNames = (ctx.facts.offers ?? []).map((o) => o.name);

  const text = (path: string, value: unknown, max: number, opts: { cta?: boolean; libre?: boolean } = {}): string => {
    let out = clean(value);
    if (opts.cta) out = sentenceCase(out.replace(/[.!¡]+$/g, ''));
    if (wordCount(out) > max) {
      const entero = out;
      out = fitWords(out, max);
      fixed.push(out === entero ? `${path}: pasa de ${max} palabras` : `${path}: recortado a ${max} palabras`);
      // Cerrar en una frase es seguro; en una coma (o sin dónde cerrar) quien lo escribe bien es la IA.
      if (!/[.!?]$/.test(out) && !path.endsWith('.alt') && !opts.libre) {
        issues.push({ path, rule: 'texto-largo', message: `Pasa de ${max} palabras: «${entero}». Reescríbelo como frase completa de ${max} palabras o menos.` });
      }
    }
    if (MONEY.test(out)) {
      issues.push({ path, rule: 'precio-inventado', message: 'Lleva un precio: los precios solo salen de la base.' });
    }
    if (out && isEnglish(out)) {
      issues.push({ path, rule: 'idioma-mezclado', message: 'Parece texto en inglés; todo va en español de México.' });
    }
    for (const re of FILLER) {
      if (re.test(out)) {
        issues.push({ path, rule: 'texto-relleno', message: `Frase de relleno («${out.match(re)?.[0]}»).` });
        break;
      }
    }
    return out;
  };

  const image = (path: string, value: unknown): PageImageRef | null => {
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, unknown>;
    const asset = clean(v.asset);
    if (!ctx.assets.includes(asset)) {
      if (asset) fixed.push(`${path}: imagen «${asset}» no existe, se quitó`);
      return null;
    }
    const alt = text(`${path}.alt`, v.alt, L.altWords);
    if (!alt) {
      issues.push({ path: `${path}.alt`, rule: 'imagen-sin-alt', message: 'Falta describir la imagen.' });
    }
    return { asset, alt };
  };

  const icon = (value: unknown): AutoIcon => ((AUTO_ICONS as readonly string[]).includes(value as string) ? (value as AutoIcon) : 'star');

  // ---- tema
  const themeRaw = (src.theme ?? {}) as Record<string, unknown>;
  const theme = {
    fontPair: (AUTO_FONT_PAIRS as readonly string[]).includes(themeRaw.fontPair as string)
      ? (themeRaw.fontPair as AutoFontPair)
      : 'festiva',
    surface: (AUTO_SURFACES as readonly string[]).includes(themeRaw.surface as string) ? (themeRaw.surface as AutoSurface) : 'claro',
    hero: (AUTO_HERO_STYLES as readonly string[]).includes(themeRaw.hero as string) ? (themeRaw.hero as AutoHeroStyle) : 'dividida',
    motif: (AUTO_MOTIFS as readonly string[]).includes(themeRaw.motif as string) ? (themeRaw.motif as AutoMotif) : 'ninguno',
    scene: (AUTO_SCENES as readonly string[]).includes(themeRaw.scene as string)
      ? (themeRaw.scene as AutoScene)
      : inferScene(
          typeof (src.seo as Record<string, unknown> | undefined)?.title === 'string' ? String((src.seo as Record<string, unknown>).title) : '',
          [
            (src.hero as Record<string, unknown> | undefined)?.titleLight,
            (src.hero as Record<string, unknown> | undefined)?.titleBold,
            (src.hero as Record<string, unknown> | undefined)?.intro,
          ]
            .filter((x) => typeof x === 'string')
            .join(' '),
        ),
  };

  // ---- portada
  const heroRaw = (src.hero ?? {}) as Record<string, unknown>;
  let titleLight = text('hero.titleLight', heroRaw.titleLight, L.heroTitleWords);
  let titleBold = text('hero.titleBold', heroRaw.titleBold, L.heroTitleWords);
  if (wordCount(`${titleLight} ${titleBold}`) > L.heroTitleWords) {
    titleLight = fitWords(titleLight, Math.max(1, L.heroTitleWords - wordCount(titleBold)));
    fixed.push('hero: título recortado');
    if (wordCount(`${titleLight} ${titleBold}`) > L.heroTitleWords) {
      issues.push({ path: 'hero.titleLight', rule: 'texto-largo', message: `El título completo pasa de ${L.heroTitleWords} palabras: acórtalo.` });
    }
  }
  if (!titleBold && titleLight) {
    titleBold = titleLight;
    titleLight = '';
  }
  if (!titleBold) issues.push({ path: 'hero.titleBold', rule: 'escaparate-incompleto', message: 'Falta el título.' });
  const hero: PageHero = {
    kicker: text('hero.kicker', heroRaw.kicker, L.kickerWords),
    titleLight,
    titleBold,
    intro: text('hero.intro', heroRaw.intro, L.heroIntroWords),
    secondaryLabel: text('hero.secondaryLabel', heroRaw.secondaryLabel, L.ctaWords, { cta: true }),
    secondaryTarget: slugId(clean(heroRaw.secondaryTarget), ''),
    image: image('hero.image', heroRaw.image),
  };
  // Portada «foto» solo con una foto real (un cartel trae texto y no se recorta a todo lo ancho).
  if (theme.hero === 'foto' && (!hero.image || hero.image.asset === 'cover')) {
    theme.hero = 'dividida';
    fixed.push('theme.hero: «foto» sin foto, queda «dividida»');
  }

  // ---- secciones
  const seen = new Set<string>();
  const uniqueId = (raw: unknown, fallback: string) => {
    let id = slugId(clean(raw), fallback);
    let n = 2;
    while (seen.has(id)) id = `${slugId(clean(raw), fallback)}-${n++}`;
    seen.add(id);
    return id;
  };

  const rawSections = Array.isArray(src.sections) ? (src.sections as Record<string, unknown>[]) : [];
  const sections: PageSection[] = [];
  rawSections.forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const p = `sections[${i}]`;
    const nav = () => text(`${p}.navLabel`, s.navLabel, L.navLabelWords, { cta: true });
    const variant: AutoVariant = s.variant === 'b' ? 'b' : 'a';
    switch (s.type) {
      case 'stats': {
        let items = (Array.isArray(s.items) ? s.items : [])
          .map((it: Record<string, unknown>, j: number) => ({
            value: clean(it?.value).slice(0, L.statValueChars),
            label: text(`${p}.items[${j}].label`, it?.label, L.statLabelWords),
          }))
          .filter((it) => it.value && it.label);
        if (items.length > 4) {
          items = items.slice(0, 4);
          fixed.push(`${p}: cifras recortadas a 4`);
        }
        if (!L.statsCounts.includes(items.length)) {
          fixed.push(`${p}: cifras quitadas (necesita 3 o 4)`);
          return;
        }
        sections.push({ type: 'stats', id: uniqueId(s.id, 'cifras'), items, note: text(`${p}.note`, s.note, 8) });
        return;
      }
      case 'highlights': {
        let items = (Array.isArray(s.items) ? s.items : [])
          .map((it: Record<string, unknown>, j: number) => ({
            icon: icon(it?.icon),
            name: text(`${p}.items[${j}].name`, it?.name, 4),
            blurb: text(`${p}.items[${j}].blurb`, it?.blurb, L.cardWords),
          }))
          .filter((it) => it.name);
        const fit = [...L.highlightsCounts].reverse().find((n) => n <= items.length);
        if (!fit) {
          fixed.push(`${p}: atracciones quitadas (menos de 3)`);
          return;
        }
        if (fit !== items.length) {
          fixed.push(`${p}: ${items.length} tarjetas → ${fit} (sin tarjeta huérfana)`);
          items = items.slice(0, fit);
        }
        sections.push({
          type: 'highlights',
          id: uniqueId(s.id, 'atracciones'),
          variant,
          image: image(`${p}.image`, s.image),
          navLabel: nav(),
          title: text(`${p}.title`, s.title, L.titleWords),
          lead: text(`${p}.lead`, s.lead, L.leadWords),
          items,
        });
        return;
      }
      case 'feature': {
        let facts = (Array.isArray(s.facts) ? s.facts : [])
          .map((f: Record<string, unknown>, j: number) => ({
            icon: icon(f?.icon),
            text: text(`${p}.facts[${j}].text`, f?.text, L.factWords),
          }))
          .filter((f) => f.text);
        if (facts.length > L.factsMax) {
          facts = facts.slice(0, L.factsMax);
          fixed.push(`${p}: datos recortados a ${L.factsMax}`);
        }
        if (facts.length < L.factsMin) {
          issues.push({ path: `${p}.facts`, rule: 'seccion-vacia', message: 'Necesita al menos 2 datos.' });
        }
        const title = text(`${p}.title`, s.title, L.titleWords);
        const accentRaw = clean(s.accent);
        sections.push({
          type: 'feature',
          id: uniqueId(s.id, 'destacado'),
          navLabel: nav(),
          title,
          accent: accentRaw && title.includes(accentRaw) ? accentRaw : '',
          image: image(`${p}.image`, s.image),
          facts,
          flip: s.flip === true,
          variant,
        });
        return;
      }
      case 'schedule': {
        // En hora de México: una función a las 20:00 ya es el día siguiente en UTC y perdía su primera fecha.
        const dias = eventDays(ctx.facts.startsAt, ctx.facts.endsAt);
        const start = dias[0] ?? null;
        const end = dias.at(-1) ?? null;
        if (!start || !end) {
          fixed.push(`${p}: calendario quitado (el evento no tiene fechas en la base)`);
          return;
        }
        const entries = (Array.isArray(s.entries) ? s.entries : [])
          .map((e: Record<string, unknown>, j: number) => ({
            date: clean(e?.date).slice(0, 10),
            label: text(`${p}.entries[${j}].label`, e?.label, 4),
          }))
          .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date >= start && e.date <= end && e.label);
        sections.push({
          type: 'schedule',
          id: uniqueId(s.id, 'calendario'),
          navLabel: nav(),
          title: text(`${p}.title`, s.title, L.titleWords),
          note: text(`${p}.note`, s.note, 10),
          entries,
        });
        return;
      }
      case 'tickets': {
        let perks = (Array.isArray(s.perks) ? s.perks : [])
          .map((x: unknown, j: number) => etiquetarBeneficio(text(`${p}.perks[${j}]`, x, L.perkWords), offerNames))
          .filter(Boolean);
        if (perks.length > L.perksMax) {
          perks = perks.slice(0, L.perksMax);
          fixed.push(`${p}: incluye recortado a ${L.perksMax}`);
        }
        const upcoming = (Array.isArray(s.upcoming) ? s.upcoming : [])
          .slice(0, L.upcomingMax)
          .map((u: Record<string, unknown>, j: number) => ({
            name: text(`${p}.upcoming[${j}].name`, u?.name, 3),
            blurb: text(`${p}.upcoming[${j}].blurb`, u?.blurb, L.cardWords),
            tag: text(`${p}.upcoming[${j}].tag`, u?.tag, 3, { cta: true }),
          }))
          .filter((u) => u.name);
        sections.push({
          type: 'tickets',
          id: uniqueId(s.id, 'boletos'),
          navLabel: nav() || 'Boletos',
          title: text(`${p}.title`, s.title, L.titleWords) || 'Tu entrada',
          perks,
          upcoming,
        });
        return;
      }
      case 'arrive': {
        let faq = (Array.isArray(s.faq) ? s.faq : [])
          .map((f: Record<string, unknown>, j: number) => ({
            q: text(`${p}.faq[${j}].q`, f?.q, L.faqQuestionWords),
            a: text(`${p}.faq[${j}].a`, f?.a, L.faqAnswerWords),
          }))
          .filter((f) => f.q && f.a && !sinDato(f.a));
        if (faq.length > L.faqMax) {
          faq = faq.slice(0, L.faqMax);
          fixed.push(`${p}: preguntas recortadas a ${L.faqMax}`);
        }
        sections.push({
          type: 'arrive',
          id: uniqueId(s.id, 'llegar'),
          navLabel: nav(),
          title: text(`${p}.title`, s.title, L.titleWords) || 'Cómo llegar',
          image: image(`${p}.image`, s.image),
          hours: sinRelleno(text(`${p}.hours`, s.hours, L.arriveLineWords)),
          transport: sinRelleno(text(`${p}.transport`, s.transport, L.arriveLineWords)),
          faq,
          notice: text(`${p}.notice`, s.notice, L.noticeWords),
        });
        return;
      }
      case 'final':
        sections.push({ type: 'final', id: uniqueId(s.id, 'cierre'), title: text(`${p}.title`, s.title, L.titleWords) });
        return;
      case 'lineup': {
        const start = ctx.facts.startsAt?.slice(0, 10) ?? null;
        const end = (ctx.facts.endsAt ?? ctx.facts.startsAt)?.slice(0, 10) ?? null;
        const entries = (Array.isArray(s.entries) ? s.entries : [])
          .map((e: Record<string, unknown>, j: number) => {
            const date = clean(e?.date).slice(0, 10);
            const ok = /^\d{4}-\d{2}-\d{2}$/.test(date) && start && end && date >= start && date <= end;
            return { date: ok ? date : '', label: text(`${p}.entries[${j}].label`, e?.label, 8) };
          })
          .filter((e) => e.label)
          .slice(0, L.lineupMax);
        if (entries.length < L.lineupMin) {
          fixed.push(`${p}: cartel de artistas quitado (menos de ${L.lineupMin})`);
          return;
        }
        sections.push({
          type: 'lineup',
          id: uniqueId(s.id, 'cartel'),
          navLabel: nav(),
          title: text(`${p}.title`, s.title, L.titleWords) || 'Cartel',
          note: text(`${p}.note`, s.note, 12),
          entries,
        });
        return;
      }
      case 'gallery': {
        const photos = ctx.assets.filter((a) => a.startsWith('photo:'));
        if (photos.length < L.galleryPhotosMin) {
          fixed.push(`${p}: galería quitada (menos de ${L.galleryPhotosMin} fotos)`);
          return;
        }
        sections.push({
          type: 'gallery',
          id: uniqueId(s.id, 'galeria'),
          navLabel: nav(),
          title: text(`${p}.title`, s.title, L.titleWords),
          lead: text(`${p}.lead`, s.lead, 20),
        });
        return;
      }
      case 'band': {
        const img = image(`${p}.image`, s.image);
        // Sin foto la banda no se quita: la tienda pone la ilustración de la escena.
        sections.push({
          type: 'band',
          id: uniqueId(s.id, 'banda'),
          title: text(`${p}.title`, s.title, 8),
          lead: text(`${p}.lead`, s.lead, 18),
          image: img && img.asset !== 'cover' ? img : null,
        });
        return;
      }
      case 'marquee': {
        const words = (Array.isArray(s.perks) ? s.perks : [])
          .map((x: unknown, j: number) => text(`${p}.perks[${j}]`, x, 4))
          .filter(Boolean)
          .slice(0, L.marqueeMax);
        if (words.length < L.marqueeMin) {
          fixed.push(`${p}: cinta quitada (menos de ${L.marqueeMin} palabras)`);
          return;
        }
        sections.push({ type: 'marquee', id: uniqueId(s.id, 'cinta'), words });
        return;
      }
      default:
        fixed.push(`${p}: tipo de sección desconocido, se quitó`);
    }
  });

  // Una sola sección de boletos (la compra es la meta de la página) y el cierre al final.
  const ticketIdx = sections.findIndex((s) => s.type === 'tickets');
  if (ticketIdx === -1) {
    const before = sections.findIndex((s) => s.type === 'arrive' || s.type === 'final');
    const t: TicketsSection = {
      type: 'tickets',
      id: uniqueId('boletos', 'boletos'),
      navLabel: 'Boletos',
      title: 'Tu entrada',
      perks: [],
      upcoming: [],
    };
    sections.splice(before === -1 ? sections.length : before, 0, t);
    fixed.push('sections: se agregó la sección de boletos');
  }
  for (let i = sections.length - 1; i >= 0; i--) {
    const s = sections[i];
    if (s.type === 'tickets' && i !== sections.findIndex((x) => x.type === 'tickets')) {
      sections.splice(i, 1);
      fixed.push('sections: boletos repetido, se quitó');
    }
    if (s.type === 'stats' && i !== sections.findIndex((x) => x.type === 'stats')) {
      sections.splice(i, 1);
      fixed.push('sections: cifras repetidas, se quitó');
    }
  }
  // La cinta suma cosas nuevas (artistas, sabores, sensaciones); si repite los nombres de las tarjetas,
  // el capataz la marca como sección repetida.
  {
    const m = sections.find((s): s is MarqueeSection => s.type === 'marquee');
    const names = new Set(sections.flatMap((s) => (s.type === 'highlights' ? s.items.map((i) => i.name.toLowerCase()) : [])));
    if (m && names.size && m.words.filter((w) => names.has(w.toLowerCase())).length * 2 >= m.words.length) {
      issues.push({
        path: `sections.${m.id}`,
        rule: 'secciones-repetidas',
        message: 'La cinta repite los nombres de las tarjetas: usa palabras nuevas (artistas, platillos, sensaciones).',
      });
    }
  }
  {
    const gi = sections.findIndex((s) => s.type === 'gallery');
    if (gi !== -1 && galleryAssets({ hero, sections }, ctx.assets).length < L.galleryPhotosMin) {
      sections.splice(gi, 1);
      fixed.push(`sections: galería quitada (menos de ${L.galleryPhotosMin} fotos que no salgan ya en la página)`);
    }
  }
  for (const [type, max] of [
    ['marquee', 1],
    ['gallery', 1],
    ['lineup', 1],
    ['band', 2],
  ] as const) {
    let n = 0;
    for (let i = 0; i < sections.length; i++) {
      if (sections[i].type === type && ++n > max) {
        sections.splice(i--, 1);
        fixed.push(`sections: ${type} de más, se quitó`);
      }
    }
  }
  const finals = sections.filter((s) => s.type === 'final');
  const rest = sections.filter((s) => s.type !== 'final');
  const final: FinalSection = (finals[0] as FinalSection | undefined) ?? { type: 'final', id: uniqueId('cierre', 'cierre'), title: '' };
  if (!final.title) final.title = 'Nos vemos ahí';
  if (finals.length !== 1 || sections[sections.length - 1]?.type !== 'final') fixed.push('sections: el cierre va al final');
  // Las cifras van justo después de la portada (como en la Feria).
  const statsIdx = rest.findIndex((s) => s.type === 'stats');
  if (statsIdx > 0) rest.unshift(rest.splice(statsIdx, 1)[0]);
  const ordered: PageSection[] = [...rest, final];

  // Larga en el teléfono: el código quita solo lo de apoyo, del más débil al más fuerte, antes de
  // pedirle una corrección a la IA (cada corrección es otra llamada que se cobra).
  const photoCount = ctx.assets.filter((a) => a.startsWith('photo:')).length;
  const budget = L.phoneScreensMax * L.phoneScreenPx;
  // Nada se quita: lo de apoyo que no quepa se guarda solo en el teléfono; en computadora sale todo.
  const guardadas = sobranEnTelefono(ordered, photoCount);
  if (guardadas.size) fixed.push(`sections: en el teléfono no salen ${[...guardadas].map((x) => `«${x}»`).join(', ')} para caber en ${L.phoneScreensMax} pantallas`);
  const phone = phoneHeight(ordered.filter((x) => !guardadas.has(x.id)), photoCount);
  if (phone > L.phoneScreensMax * L.phoneScreenPx) {
    const optional = ordered.filter((s) => ['band', 'gallery', 'marquee', 'stats', 'lineup', 'feature'].includes(s.type)).map((s) => s.id);
    issues.push({
      path: 'sections',
      rule: 'pagina-larga',
      message: `En el teléfono la página mediría unas ${(phone / L.phoneScreenPx).toFixed(1)} pantallas (máximo ${L.phoneScreensMax}). Quita una o dos secciones de apoyo${optional.length ? ` (${optional.join(', ')})` : ''} o recorta tarjetas.`,
    });
  }
  if (ordered.length > L.sectionsMax) {
    issues.push({ path: 'sections', rule: 'texto-de-mas-pagina', message: `Hay ${ordered.length} secciones; máximo ${L.sectionsMax}.` });
  }
  if (ordered.length < L.sectionsMin) {
    issues.push({
      path: 'sections',
      rule: 'escaparate-incompleto',
      message: `Solo hay ${ordered.length} secciones; mínimo ${L.sectionsMin}.`,
    });
  }
  // Riqueza sin fotos (Adam, 14-12-2026): una página de puras tarjetas con ícono se ve pobre.
  if (photoCount === 0) {
    if (!ordered.some((s) => s.type === 'feature' || s.type === 'band')) {
      issues.push({
        path: 'sections',
        rule: 'pagina-pobre',
        message:
          'No hay fotos y la página no trae feature ni band: agrega una feature (2 a 4 datos con ícono) y una band (frase de emoción) con "image" vacía; la tienda les pone ilustración.',
      });
    } else if (ordered.length < L.sectionsMinNoPhotos && phoneHeight(ordered, 0) < budget - 700) {
      issues.push({
        path: 'sections',
        rule: 'pagina-pobre',
        message: `Sin fotos la página necesita al menos ${L.sectionsMinNoPhotos} secciones (hay ${ordered.length}): agrega la que falte de highlights, marquee, feature, band o arrive con preguntas frecuentes.`,
      });
    }
  }

  // Menú: máximo 5 enlaces; los demás se quedan fuera del menú.
  let navCount = 0;
  for (const s of ordered) {
    if ('navLabel' in s && s.navLabel) {
      navCount += 1;
      if (navCount > L.navLinksMax && s.type !== 'tickets') {
        s.navLabel = '';
        fixed.push(`${s.id}: fuera del menú (máximo ${L.navLinksMax})`);
      }
    }
  }

  // El botón secundario no repite al principal («Ver boletos» ya lo es) y lleva a una sección que existe.
  const ticketsId = ordered.find((s) => s.type === 'tickets')?.id;
  if (/boleto|entrada|comprar/i.test(hero.secondaryLabel) || (ticketsId && hero.secondaryTarget === ticketsId)) {
    fixed.push('hero.secondaryLabel: repetía el botón de boletos');
    hero.secondaryLabel = '';
    hero.secondaryTarget = '';
  }
  if (hero.secondaryLabel && !ordered.some((s) => s.id === hero.secondaryTarget)) {
    const target = ordered.find((s) => s.type === 'lineup' || s.type === 'schedule' || s.type === 'feature' || s.type === 'highlights');
    hero.secondaryTarget = target?.id ?? '';
    if (!target) hero.secondaryLabel = '';
  }
  if (!hero.secondaryLabel) hero.secondaryTarget = '';

  // §2k-8: dos secciones con más de 60 % de palabras clave en común.
  for (let a = 0; a < ordered.length; a++) {
    for (let b = a + 1; b < ordered.length; b++) {
      const ka = keywords(sectionText(ordered[a]));
      const kb = keywords(sectionText(ordered[b]));
      if (ka.size < 5 || kb.size < 5) continue;
      let common = 0;
      ka.forEach((k) => kb.has(k) && (common += 1));
      if (common / Math.max(ka.size, kb.size) > L.repeatedOverlap) {
        issues.push({
          path: `sections.${ordered[b].id}`,
          rule: 'secciones-repetidas',
          message: `Repite lo de «${ordered[a].id}»; una sola sección por idea.`,
        });
      }
    }
  }

  // ---- rutas del sitio («El evento», «Cómo llegar», «Preguntas»)
  const infoRaw = (src.info ?? {}) as Record<string, unknown>;
  const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const homeFaq = new Set(ordered.flatMap((s) => (s.type === 'arrive' ? s.faq.map((f) => f.q.toLocaleLowerCase('es-MX')) : [])));
  const crudo: PageInfo = {
    story: (Array.isArray(infoRaw.story) ? infoRaw.story : [])
      .map((x: unknown, j: number) => text(`info.story[${j}]`, x, L.storyWords))
      .filter(Boolean)
      .slice(0, L.storyMax),
    about: (Array.isArray(infoRaw.about) ? infoRaw.about : [])
      .map((x: unknown, j: number) => text(`info.about[${j}]`, x, L.aboutWords))
      .filter(Boolean)
      .slice(0, L.aboutMax),
    audience: text('info.audience', infoRaw.audience, L.audienceWords),
    program: arr(infoRaw.program)
      .map((x, j) => ({
        // Completo o vacío, nunca a media frase (antes quedaba «Antes de tu»).
        time: momentoCorto(clean(x?.time)),
        title: text(`info.program[${j}].title`, x?.title, 6),
        detail: text(`info.program[${j}].detail`, x?.detail, 24),
      }))
      .filter((x) => x.title)
      .slice(0, L.programMax),
    transport: arr(infoRaw.transport)
      .map((x, j) => ({
        title: text(`info.transport[${j}].title`, x?.title, 4),
        detail: text(`info.transport[${j}].detail`, x?.detail, 25),
      }))
      .filter((x) => x.title && x.detail)
      .slice(0, L.transportMax),
    rules: (Array.isArray(infoRaw.rules) ? infoRaw.rules : [])
      .map((x: unknown, j: number) => text(`info.rules[${j}]`, x, 18))
      .filter(Boolean)
      .slice(0, L.rulesMax),
    faq: arr(infoRaw.faq)
      .map((x, j) => ({
        q: text(`info.faq[${j}].q`, x?.q, L.faqQuestionWords),
        a: text(`info.faq[${j}].a`, x?.a, L.faqAnswerWords),
      }))
      // La misma pregunta no sale en la portada y en «Preguntas», aunque la diga con otras palabras.
      .filter((x, j, lista) => x.q && x.a && ![...homeFaq, ...lista.slice(0, j).map((y) => y.q)].some((q) => mismaPregunta(q, x.q)))
      .slice(0, L.infoFaqMax),
    stats: arr(infoRaw.stats)
      .map((x) => ({ value: fitChars(clean(x?.value), 10), label: fitWords(clean(x?.label), 4) }))
      .filter((x) => x.value && x.label)
      .slice(0, 4),
    host: text('info.host', infoRaw.host, 50),
    services: arr(infoRaw.services)
      .map((x, j) => ({
        title: text(`info.services[${j}].title`, x?.title, 4),
        detail: text(`info.services[${j}].detail`, x?.detail, 20),
      }))
      .filter((x) => x.title && x.detail)
      .slice(0, 6),
  };
  // Relleno sin dato («aún se confirma», «consulta antes de tu visita»): se quita y se dice, no se publica.
  const limpia = limpiarInfo(crudo);
  // Reglas, servicios y consejos que nadie dio («lleva ropa abrigadora»): no se publican, se le preguntan al cliente.
  const porConfirmar: string[] = [];
  const consta = (texto: string) => {
    if (ctx.fuente === undefined || !sinFuente(texto, ctx.fuente)) return true;
    porConfirmar.push(`Confirmar con el cliente: ${texto}`);
    return false;
  };
  const info: PageInfo = {
    ...limpia,
    transport: limpia.transport.filter((t) => consta(`${t.title}: ${t.detail}`)),
    rules: limpia.rules.filter(consta),
    faq: limpia.faq.filter((f) => consta(`${f.q} ${f.a}`)),
    services: limpia.services.filter((s) => consta(`${s.title}: ${s.detail}`)),
  };
  for (const s of ordered) if (s.type === 'arrive') s.faq = s.faq.filter((f) => consta(`${f.q} ${f.a}`));
  if (porConfirmar.length) fixed.push(`${porConfirmar.length} dato(s) sin fuente, pasaron a pendientes`);
  const quitadas = crudo.faq.length - info.faq.length;
  if (quitadas) fixed.push(`info.faq: ${quitadas} pregunta(s) sin respuesta cierta, se quitaron`);
  if (JSON.stringify({ ...crudo, faq: [] }) !== JSON.stringify({ ...info, faq: [] })) fixed.push('info: frases sin dato, se quitaron');
  // Solo se exige en fichas que ya traen el bloque (las de antes del 14-12-2026 no lo tienen).
  if (src.info !== undefined) {
    if (info.about.length < L.aboutMin) {
      issues.push({
        path: 'info.about',
        rule: 'ruta-vacia',
        message: `«El evento» necesita ${L.aboutMin} o ${L.aboutMax} párrafos en info.about (hay ${info.about.length}).`,
      });
    }
    if (info.faq.length + homeFaq.size < L.infoFaqMin) {
      issues.push({
        path: 'info.faq',
        rule: 'ruta-vacia',
        message: `«Preguntas» necesita al menos ${L.infoFaqMin} preguntas entre arrive.faq e info.faq, sin repetir.`,
      });
    }
  }

  const seoRaw = (src.seo ?? {}) as Record<string, unknown>;
  const page: StorefrontPage = {
    version: STOREFRONT_PAGE_VERSION,
    theme,
    hero,
    sections: ordered,
    info,
    seo: {
      title: fitChars(clean(seoRaw.title), L.seoTitleChars),
      description: fitChars(clean(seoRaw.description), L.seoDescriptionChars),
    },
    sources: (Array.isArray(src.sources) ? src.sources : [])
      .map((u) => clean(u))
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, 12),
    pending: [...(Array.isArray(src.pending) ? src.pending : []), ...porConfirmar]
      .map((x) => clean(x))
      .filter(Boolean)
      .slice(0, 12),
  };

  const total = pageWordCount(page);
  if (total > L.pageWords) {
    issues.push({ path: 'page', rule: 'texto-de-mas-pagina', message: `La página tiene ${total} palabras; máximo ${L.pageWords}.` });
  }

  return { page, issues, fixed };
}

// ---------------------------------------------------------------- colores con contraste

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function luminance(hex: string): number {
  const rgb = hexToRgb(hex) ?? [0, 0, 0];
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mix(a: string, b: string, t: number): string {
  const ra = hexToRgb(a) ?? [0, 0, 0];
  const rb = hexToRgb(b) ?? [0, 0, 0];
  return rgbToHex([0, 1, 2].map((i) => ra[i] + (rb[i] - ra[i]) * t) as [number, number, number]);
}

/** Saturación HSL (0–1): distingue un color de marca de un gris. */
function saturation(hex: string): number {
  const [r, g, b] = (hexToRgb(hex) ?? [0, 0, 0]).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (l > 0.5 ? 2 - max - min : max + min);
}

/** Oscurece (o aclara) el color hasta llegar al contraste pedido contra `bg`. */
export function ensureContrast(color: string, bg: string, min: number): string {
  if (!hexToRgb(color)) return luminance(bg) > 0.5 ? '#111111' : '#ffffff';
  if (contrastRatio(color, bg) >= min) return color.toLowerCase();
  const target = luminance(bg) > 0.4 ? '#000000' : '#ffffff';
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const c = mix(color, target, t);
    if (contrastRatio(c, bg) >= min) return c;
  }
  return target;
}

export type AutoThemeTokens = Record<
  | '--auto-bg'
  | '--auto-soft'
  | '--auto-ink'
  | '--auto-muted'
  | '--auto-line'
  | '--auto-deep'
  | '--auto-deep-ink'
  | '--auto-action'
  | '--auto-action-hover'
  | '--auto-on-action'
  | '--auto-accent-ink'
  | '--auto-support'
  | '--auto-pop'
  | '--auto-pop-ink'
  | '--auto-deep-soft'
  | '--auto-art-s'
  | '--auto-art-p',
  string
>;

/**
 * Colores de la página desde la marca del cliente, con contraste garantizado:
 * texto ≥ 7:1 sobre el fondo, botón ≥ 4.5:1 con su letra, acento de texto ≥ 4.5:1.
 * Sin degradados (regla `degradado-morado`): todo es color plano.
 */
export function autoThemeTokens(
  brand: { primary: string; secondary: string; accent: string | null },
  surface: AutoSurface,
): AutoThemeTokens {
  const primary = hexToRgb(brand.primary) ? brand.primary : '#1f2a5c';
  const secondary = hexToRgb(brand.secondary) ? brand.secondary : primary;
  // El botón de compra necesita color: si la marca solo trae grises (colores de respaldo del alta),
  // se toma el primer color con saturación y, si no hay, un coral de respaldo.
  const vivid = [brand.accent ?? '', secondary, primary].find((c) => hexToRgb(c) && saturation(c) >= 0.28);
  const action = vivid ?? '#e8473b';
  const dark = surface === 'oscuro';

  const bg = dark ? mix(primary, '#05060a', 0.86) : '#ffffff';
  const soft = dark ? mix(primary, '#05060a', 0.76) : mix(primary, '#ffffff', 0.94);
  const ink = dark ? '#f6f5fb' : ensureContrast(mix(primary, '#0b0b12', 0.82), bg, 12);
  const muted = ensureContrast(dark ? mix(ink, bg, 0.3) : mix(ink, '#ffffff', 0.32), soft, 4.6);
  const line = dark ? mix(bg, '#ffffff', 0.14) : mix(primary, '#ffffff', 0.86);
  const deep = ensureContrast(mix(primary, '#05060a', dark ? 0.55 : 0.35), '#ffffff', 9);
  const onAction = contrastRatio(action, '#ffffff') >= 4.5 ? '#ffffff' : '#111111';
  const actionBg = onAction === '#ffffff' ? action : action;
  const actionSafe = contrastRatio(actionBg, onAction) >= 4.5 ? actionBg : ensureContrast(actionBg, onAction, 4.5);
  const hover = onAction === '#ffffff' ? mix(actionSafe, '#000000', 0.14) : mix(actionSafe, '#ffffff', 0.18);
  const accentInk = ensureContrast(action, soft, 4.6);
  const support = ensureContrast(secondary, dark ? bg : '#ffffff', 3.2);
  // Tercer color de la marca para adornos (papel picado, confeti, estelares del cartel).
  // Solo un color con saturación: un negro o gris de marca saldría gris apagado sobre el fondo fuerte.
  const pop =
    [brand.accent ?? '', secondary, primary].find(
      (c) => hexToRgb(c) && saturation(c) >= 0.28 && c.toLowerCase() !== action.toLowerCase(),
    ) ?? action;
  const popInk = ensureContrast(pop, deep, 4.6);
  const deepSoft = mix(deep, '#ffffff', 0.28);

  return {
    '--auto-bg': bg,
    '--auto-soft': soft,
    '--auto-ink': ink,
    '--auto-muted': muted,
    '--auto-line': line,
    '--auto-deep': deep,
    '--auto-deep-ink': '#ffffff',
    '--auto-action': actionSafe,
    '--auto-action-hover': hover,
    '--auto-on-action': onAction,
    '--auto-accent-ink': accentInk,
    '--auto-support': support,
    '--auto-pop': pop,
    '--auto-pop-ink': popInk,
    '--auto-deep-soft': deepSoft,
    // Colores de la marca tal cual para las ilustraciones (van sobre el color fuerte, no sobre blanco).
    '--auto-art-s': ensureContrast(secondary, deep, 3),
    '--auto-art-p': ensureContrast(pop, deep, 3),
  };
}

/** Días del evento (AAAA-MM-DD, zona de México) para el calendario; máximo 31. */
export function eventDays(startsAt: string | null, endsAt: string | null): string[] {
  if (!startsAt) return [];
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(iso),
    );
  const first = day(startsAt);
  // Una noche que termina de madrugada (8 p. m. a 2 a. m.) es un solo día, el del inicio. Si es una sola función larga (hasta
  // 14 horas) puede acabar por la mañana; en un evento de varios días, el último cuenta si pasa de las 6 a. m.
  const horas = endsAt ? (new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 3600_000 : 0;
  const fin = endsAt ? day(new Date(new Date(endsAt).getTime() - (horas <= 14 ? 12 : 6) * 3600_000).toISOString()) : first;
  const last = fin < first ? first : fin;
  const out: string[] = [];
  const d = new Date(`${first}T12:00:00Z`);
  while (out.length < 31) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > last) break;
    out.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
