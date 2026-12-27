/**
 * Configuración del evento del storefront (por tenant).
 *
 * Única fuente de verdad del copy del home. Cambiar fecha, sede, precios o
 * atracciones se hace aquí — ningún componente lleva texto ni fechas hardcodeadas.
 *
 * Usa `resolveEventConfig(tenantSlug)` con `x-ebt-tenant` o
 * `NEXT_PUBLIC_EVENT_SLUG`. En local sin slug → Pumpkin Zone.
 *
 * ⚠ DATOS POR CONFIRMAR (marcados con TODO): fechas/precios de placeholder.
 * No publiques sin confirmar con el operador.
 */

export type TicketTier = {
  id: string;
  name: string;
  price: number;
  blurb: string;
  perks: string[];
  /**
   * Zona/oferta correspondiente en el evento sembrado — se pasa como
   * `?zone=` a /events/<slug> para preseleccionarla. Debe coincidir con el
   * nombre de zona del inventario real.
   */
  zone?: string;
  featured?: boolean;
  soldOut?: boolean;
};

export type Attraction = {
  id: string;
  name: string;
  blurb: string;
  /** Clave del ícono en `AttractionIcon`. */
  icon: 'pumpkin' | 'ghost' | 'film' | 'axe' | 'ferris' | 'market' | 'paw' | 'flame' | 'mic' | 'cow' | 'pavilion' | 'mole';
};

export type EventConfig = {
  /** Identidad de marca del storefront (no confundir con slug de API). */
  brand: 'pumpkin' | 'terror' | 'feria' | 'auto';
  /**
   * Tarjeta Open Graph del evento (PNG 1200x630 bajo `public/og/`).
   * PNG y no SVG a proposito: WhatsApp, Facebook y X descartan el SVG y el
   * enlace se comparte sin imagen. Es el canal por el que mas se difunde.
   */
  ogImage: string;
  /** Foto del evento (nunca un cartel) para acompañar boletos y entrar. */
  foto?: string;
  name: string;
  /** Tienda con varios eventos distintos a la venta: el nombre del cliente, para encabezado y pie. */
  siteName?: string;
  slug: string;
  edition: string;
  tagline: string;
  intro: string;
  startsAt: string;
  endsAt: string;
  scheduleLabel: string;
  hoursLabel: string;
  venue: {
    name: string;
    city: string;
    state: string;
    exclusivityNote: string;
    mapsUrl: string;
  };
  producers: readonly string[];
  attractions: readonly Attraction[];
  tickets: readonly TicketTier[];
};

const PUMPKIN: EventConfig = {
  brand: 'pumpkin',
  ogImage: '/og/pumpkin.png',
  name: 'Pumpkin Zone',
  /**
   * TODO(confirmar): slug del evento sembrado en la base. El CTA de boletos
   * lleva a /events/<slug>, que es donde viven holds, precios y checkout real.
   */
  slug: 'pumpkin-zone-2026',
  edition: '5ª Edición',
  tagline: 'El lugar donde el otoño y Halloween se encuentran',
  intro:
    'Cientos de calabazas reales, luces cálidas y una noche que no se parece a ninguna otra. ' +
    'Puebla vuelve a encender la temporada.',

  // TODO(confirmar): fechas de la edición 2026.
  startsAt: '2026-10-29T11:00:00-06:00',
  endsAt: '2026-11-02T00:00:00-06:00',
  scheduleLabel: '29 oct — 2 nov, 2026',
  hoursLabel: '11:00 am — Medianoche',

  venue: {
    name: 'Downtown Lomas de Angelópolis',
    city: 'Puebla',
    state: 'Puebla',
    /** El organizador comunica sede única cada año — es un mensaje anti-fraude real. */
    exclusivityNote:
      'Sede única. No estamos asociados con eventos de calabazas en otras sedes.',
    mapsUrl: 'https://maps.google.com/?q=Downtown+Lomas+de+Angelopolis+Puebla',
  },

  producers: ['Ricordi', 'Murad Producciones'],

  attractions: [
    {
      id: 'patch',
      name: 'Campo de calabazas',
      blurb: 'Cientos de calabazas reales entre pacas de heno y luces colgantes.',
      icon: 'pumpkin',
    },
    {
      id: 'pasaje',
      name: 'Pasaje Siniestro',
      blurb: 'La casa del terror que todos vienen a contar después.',
      icon: 'ghost',
    },
    {
      id: 'talleres',
      name: 'Talleres de tallado',
      blurb: 'Talla tu calabaza y llévatela. Cuchillo, plantilla y paciencia incluidos.',
      icon: 'flame',
    },
    {
      id: 'cine',
      name: 'Cine al aire libre',
      blurb: 'Clásicos de temporada bajo el cielo de Angelópolis.',
      icon: 'film',
    },
    {
      id: 'juegos',
      name: 'Juegos mecánicos',
      blurb: 'La rueda, las luces y la vista completa del campo desde arriba.',
      icon: 'ferris',
    },
    {
      id: 'hachas',
      name: 'Lanzamiento de hachas',
      blurb: 'Con supervisión, con casco, y con más adrenalina de la que esperas.',
      icon: 'axe',
    },
    {
      id: 'bazar',
      name: 'Bazar de temporada',
      blurb: 'Marcas locales, comida de otoño y cosas que no vas a encontrar en otro lado.',
      icon: 'market',
    },
    {
      id: 'pet',
      name: 'Zona pet friendly',
      blurb: 'Tu perro también trae disfraz. Aquí lo puede presumir.',
      icon: 'paw',
    },
  ],

  // Precio 2025 verificado: $50. TODO(confirmar): precio 2026.
  tickets: [
    {
      id: 'general',
      zone: 'General',
      name: 'Entrada general',
      price: 50,
      featured: false,
      blurb:
        'Acceso a todo el festival: campo de calabazas, escenarios fotográficos, ' +
        'bazar, corredor gastronómico, cine al aire libre y shows nocturnos.',
      perks: [
        'Campo con cientos de calabazas reales',
        'Más de 25 escenarios para fotos',
        'Cine al aire libre y shows de fuego',
        'Bazar y corredor gastronómico',
        'Pet friendly (con correa)',
      ],
    },
  ],
};

/** Placeholder Casa del Terror — TODO confirmar operador. */
const TERROR: EventConfig = {
  brand: 'terror',
  ogImage: '/og/terror.png',
  name: 'Casa del Terror',
  slug: 'terror-2026',
  edition: 'Temporada 2026',
  tagline: 'Turnos guiados · cupo limitado',
  intro:
    'Fecha, hora y QR. Cupo por entrada — sin filas improvisadas.',

  // TODO(confirmar operador): fechas reales de temporada.
  startsAt: '2026-10-01T19:00:00-06:00',
  endsAt: '2026-11-02T23:00:00-06:00',
  scheduleLabel: 'vie–dom · oct–nov 2026',
  hoursLabel: '19:00 — 22:00',

  venue: {
    name: 'Casa del Terror Puebla',
    city: 'Puebla',
    state: 'Puebla',
    exclusivityNote:
      'Boletos oficiales por turno. Comprar fuera de este sitio no garantiza tu acceso.',
    mapsUrl: 'https://maps.google.com/?q=Puebla+Mexico',
  },

  producers: [],

  attractions: [
    {
      id: 'pasaje',
      name: 'Recorrido por turno',
      blurb: 'Grupos con cupo fijo. Llega a tu horario y sigue al guía.',
      icon: 'ghost',
    },
    {
      id: 'atmosphere',
      name: 'Noche controlada',
      blurb: 'Entrada escalonada para que el recorrido no se sature.',
      icon: 'flame',
    },
    {
      id: 'qr',
      name: 'Acceso con QR',
      blurb: 'Tu boleto digital es el pase. Sin reimpresión en taquilla.',
      icon: 'axe',
    },
  ],

  tickets: [
    {
      id: 'general',
      zone: 'General',
      name: 'General',
      price: 180,
      featured: true,
      blurb: 'Un turno guiado. Eliges fecha y hora antes de pagar.',
      perks: [
        'Entrada por horario elegido',
        'Cupo limitado por turno',
        'Acceso con código QR',
      ],
    },
  ],
};

/**
 * Feria de Puebla 2027 — feriapuebla.experiencebt.com.mx.
 *
 * Fuentes públicas (consultadas dic-2026): edición 2026 del 23-abr al 10-may en
 * el Centro Expositor de Los Fuertes, entrada general $50, Teatro del Pueblo
 * incluido con la entrada, Palenque aparte ($690–$6,900), +2 millones de
 * visitantes y 10 pabellones (Chilango, Publimetro, Excélsior).
 *
 * TODO(confirmar con el Patronato): fechas y precio 2027. Se usan las fechas
 * que circulan para 2027 (22-abr → 9-may) y el precio de 2026.
 */
const FERIA: EventConfig = {
  brand: 'feria',
  ogImage: '/og/feria.png',
  foto: '/feria/atr-noche-1600.webp',
  name: 'Feria de Puebla',
  slug: 'feria-puebla-2027',
  edition: 'Edición 2027',
  tagline: 'La fiesta más grande de Puebla',
  intro:
    'Dieciocho días de música, juegos, mole y fuegos artificiales en el corazón ' +
    'histórico de Los Fuertes. Tu entrada incluye el Teatro del Pueblo.',

  startsAt: '2027-04-22T10:00:00-06:00',
  endsAt: '2027-05-09T23:59:00-06:00',
  scheduleLabel: '22 abr — 9 may, 2027',
  hoursLabel: '10:00 a. m. a 2:00 a. m.',

  venue: {
    name: 'Centro Expositor de Puebla',
    city: 'Puebla',
    state: 'Puebla',
    exclusivityNote:
      'Compra solo en este sitio o en taquillas autorizadas. Cada QR entra una sola vez: ' +
      'un boleto comprado en redes o reventa puede estar duplicado.',
    mapsUrl: 'https://maps.google.com/?q=Centro+Expositor+Los+Fuertes+Puebla',
  },

  producers: [],

  attractions: [
    {
      id: 'teatro',
      name: 'Teatro del Pueblo',
      blurb: 'Conciertos cada noche desde las 21:00. Incluido con tu entrada.',
      icon: 'mic',
    },
    {
      id: 'palenque',
      name: 'Palenque',
      blurb: 'Los grandes del regional y el pop, en formato íntimo. Boleto aparte.',
      icon: 'flame',
    },
    {
      id: 'juegos',
      name: 'Juegos mecánicos',
      blurb: 'Rueda de la fortuna, montañas y la zona infantil, abiertos hasta tarde.',
      icon: 'ferris',
    },
    {
      id: 'pabellones',
      name: 'Pabellones',
      blurb: 'Tecnología, fútbol, Fuerzas Armadas, artesanos y el país invitado.',
      icon: 'pavilion',
    },
    {
      id: 'cocina',
      name: 'Cocineras tradicionales',
      blurb: 'Mole poblano, chalupas, cemitas y camotes hechos por manos poblanas.',
      icon: 'mole',
    },
    {
      id: 'ganadera',
      name: 'Expo ganadera',
      blurb: 'La tradición agropecuaria del estado, con exhibiciones y concursos.',
      icon: 'cow',
    },
  ],

  tickets: [
    {
      id: 'general',
      zone: 'General',
      name: 'Entrada General',
      price: 50,
      featured: true,
      blurb: 'Un día completo de feria. Elige tu día al llegar: el QR vale una entrada.',
      perks: [
        'Teatro del Pueblo incluido',
        'Pabellones, expo y zona gastronómica',
        'Acceso rápido con QR en torniquete',
      ],
    },
  ],
};

function normalizeTenantSlug(tenantSlug?: string | null): string {
  const fromArg = tenantSlug?.trim() ?? '';
  if (fromArg) return fromArg.toLowerCase();
  return (process.env.NEXT_PUBLIC_EVENT_SLUG ?? '').trim().toLowerCase();
}

function isTerrorSlug(slug: string): boolean {
  if (!slug) return false;
  if (slug === 'terror') return true;
  return slug.startsWith('terror-');
}

function isFeriaSlug(slug: string): boolean {
  if (!slug) return false;
  return slug === 'feriapuebla' || slug.startsWith('feria-puebla') || slug.startsWith('feriapuebla-');
}

function isPumpkinSlug(slug: string): boolean {
  if (!slug) return true;
  return (
    slug === 'pumpkin' ||
    slug === 'pumpkin-zone' ||
    slug.startsWith('pumpkin-') ||
    slug.startsWith('pumpkin_')
  );
}

/**
 * Resuelve copy/precios del storefront según tenant.
 * - `terror` / `terror-*` → Casa del Terror (placeholder)
 * - `feriapuebla` / `feria-puebla-*` → Feria de Puebla 2027
 * - `pumpkin` / `pumpkin-zone` / vacío / null → Pumpkin Zone (default local)
 */
export function resolveEventConfig(tenantSlug?: string | null): EventConfig {
  const slug = normalizeTenantSlug(tenantSlug);
  if (isTerrorSlug(slug)) return TERROR;
  if (isFeriaSlug(slug)) return FERIA;
  if (isPumpkinSlug(slug)) return PUMPKIN;
  // Tenant desconocido: no inventar marca ajena; default local Pumpkin.
  return PUMPKIN;
}

/**
 * Default de módulo (env / build). En server components preferir
 * `resolveEventConfig` con `x-ebt-tenant`.
 */
export const EVENT: EventConfig = resolveEventConfig();

/** Formatea un precio MXN sin decimales — los boletos siempre son cerrados. */
export function formatPrice(pesos: number): string {
  // Con centavos van los dos: «$287.70», nunca «$287.7».
  const centavos = Number.isInteger(Math.round(pesos * 100) / 100) ? 0 : 2;
  return `$${pesos.toLocaleString('es-MX', { minimumFractionDigits: centavos, maximumFractionDigits: centavos })}`;
}

export type Slide = {
  id: string;
  title: string;
  caption: string;
  /**
   * Ruta bajo `public/`. Si es `null`, el carrusel dibuja una escena generada
   * con el mismo lenguaje visual — así el home se ve terminado sin assets.
   * Suelta las fotos en `public/pumpkin/` y pon la ruta aquí.
   */
  src: string | null;
  /** Tono de la escena generada cuando no hay foto. */
  scene: 'field' | 'lanterns' | 'passage' | 'carving' | 'night';
};

/** Galería visual Pumpkin — se conserva; el tenant terror no debe reclamar el nombre. */
export const GALLERY: Slide[] = [
  {
    id: 'field',
    title: 'El campo de calabazas',
    caption: 'Cientos de calabazas reales entre pacas de heno, al atardecer.',
    src: '/pumpkin/field.svg',
    scene: 'field',
  },
  {
    id: 'lanterns',
    title: 'Luces de temporada',
    caption: 'Cuando cae la noche, todo el campo se enciende.',
    src: '/pumpkin/lanterns.svg',
    scene: 'lanterns',
  },
  {
    id: 'passage',
    title: 'Pasaje Siniestro',
    caption: 'La casa del terror que todos vienen a contar después.',
    src: '/pumpkin/passage.svg',
    scene: 'passage',
  },
  {
    id: 'carving',
    title: 'Talleres de tallado',
    caption: 'Talla tu calabaza y llévatela a casa.',
    src: '/pumpkin/carving.svg',
    scene: 'carving',
  },
  {
    id: 'night',
    title: 'Shows nocturnos',
    caption: 'Acrobacia, teatro y fuego bajo el cielo de Angelópolis.',
    src: '/pumpkin/night.svg',
    scene: 'night',
  },
];
