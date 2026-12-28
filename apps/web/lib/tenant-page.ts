import type { CambioDeVenta } from './sales';
import { escenaDe, eventDays, identidadDeTienda, leerEncuadre, limpiarFicha, llenaPortada, perksForOffer, sinDiasDeMas, type PapelesDeColor, type RecetaLogo, type StorefrontEventFacts, type StorefrontPage } from '@boletera/shared';
import { buyerIpHeaders, SERVER_API_BASE } from './api';
import { memoriaCorta } from './memoria-corta';
import type { StorefrontSaleSettings } from './storefront-types';
import { resolveEventConfig, type EventConfig } from './event-config';

/**
 * Página de venta armada desde el panel (ficha de la IA) para tenants que no
 * tienen portada propia en el código. La Feria, Pumpkin y Terror siguen con la
 * suya; cualquier otro subdominio dibuja su ficha con `components/auto/`.
 */
export type PublicStorefront = {
  /** El evento sigue en borrador: la tienda dice «Muy pronto», no invita a ver boletos que aún no existen. Lo pone la tienda. */
  pronto?: boolean;
  /** Cuándo abre la venta de un evento ya anunciado («15 de enero, 10 a. m.»). Vacío si ya abrió o no hay fecha. */
  abre?: string;
  /** Hora en que cambia la venta: la página se pone al día sola. */
  cambio?: CambioDeVenta | null;
  page: StorefrontPage | null;
  preview: boolean;
  facts: StorefrontEventFacts;
  brand: {
    name: string;
    wordmark: string | null;
    logoUrl: string | null;
    /** Logotipo armado por la plataforma. Si el cliente subió el suyo, null y manda `logoUrl`. */
    logotipo?: RecetaLogo | null;
    primary: string;
    secondary: string;
    accent: string | null;
  };
  /** Hay otros eventos distintos a la venta; falta en APIs anteriores al 25-12. */
  severalEvents?: boolean;
  assets: Record<string, string>;
  /** Colores de la página, sacados de sus fotos y su marca; los pone `loadTenantStorefront`. */
  papeles?: PapelesDeColor;
  /** Píxeles del evento principal; falta en APIs anteriores al 18-12. */
  tracking?: StorefrontSaleSettings['tracking'];
};

/** Slugs con portada hecha a mano en el código. Vacío = desarrollo local (Pumpkin). */
export function hasBuiltInHome(tenantSlug: string | null | undefined): boolean {
  const slug = (tenantSlug ?? '').trim().toLowerCase();
  if (!slug) return true;
  return (
    slug === 'terror' ||
    slug.startsWith('terror-') ||
    slug === 'feriapuebla' ||
    slug.startsWith('feria-puebla') ||
    slug.startsWith('feriapuebla-') ||
    slug === 'pumpkin' ||
    slug === 'pumpkin-zone' ||
    slug.startsWith('pumpkin-') ||
    slug.startsWith('pumpkin_')
  );
}

/** 5 s: el precio nuevo se ve casi al momento y el cobro siempre lo confirma la API. */
const fichaPublica = memoriaCorta<PublicStorefront | null>({ frescoMs: 5_000, respaldoMs: 10 * 60_000 });

/** Lee la ficha pública (memoria de 5 s) o el borrador con `preview` (siempre recién leído). */
export async function loadTenantStorefront(
  tenantSlug: string,
  preview?: string | null,
): Promise<PublicStorefront | null> {
  try {
    if (preview) return await pedirFicha(tenantSlug, preview);
    return await fichaPublica(tenantSlug, () => pedirFicha(tenantSlug));
  } catch {
    return null;
  }
}

/** null = el cliente no existe. Un rechazo por exceso, un error o el silencio de la API lanza. */
async function pedirFicha(tenantSlug: string, preview?: string): Promise<PublicStorefront | null> {
  const qs = new URLSearchParams({ slug: tenantSlug });
  if (preview) qs.set('preview', preview);
  const res = await fetch(`${SERVER_API_BASE}/tenant/storefront-page?${qs.toString()}`, {
    cache: 'no-store',
    headers: await buyerIpHeaders(),
    signal: AbortSignal.timeout(4000),
  });
  if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) return null;
  if (!res.ok) throw new Error(`storefront-page ${res.status}`);
  const sf = (await res.json()) as PublicStorefront;
  // Las fichas ya guardadas también salen sin horas cortadas ni relleno.
  return conColores(sf.page ? { ...sf, page: sinDiasDeMas(limpiarFicha(sf.page), eventDays(sf.facts.startsAt, sf.facts.endsAt).length) } : sf);
}

/** «15:00» en un texto de la ficha → «3 p. m.», como el resto de la página, sin partirse entre renglones. */
function conHoras<T>(v: T): T {
  if (typeof v === 'string') return v.replace(/(?<![\d:])(\d{1,2}):(\d{2})(?!\d|:|\s*[ap]\.?\s?m)(?: h(?:oras|rs)?\b)?/gi, (t, h: string, m: string) => (Number(h) < 24 && Number(m) < 60 ? showtimesLabel([`${h.padStart(2, '0')}:${m}`]) : t)).replace(/([ap]\.\s?m\.)\./g, '$1').replace(/(\d) ?([ap])\. ?m\./g, '$1\u00a0$2.\u00a0m.') as T;
  if (Array.isArray(v)) return v.map(conHoras) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conHoras(x)])) as T;
  return v;
}

/** Los colores de sus fotos y su marca visten toda la tienda: portada, rutas, compra y pago. */
function conColores(sf: PublicStorefront): PublicStorefront {
  const { papeles, propuesta } = identidadDeTienda({ facts: sf.facts, page: sf.page, marca: sf.brand, assets: sf.assets });
  // Sin logo del cliente ni uno escogido en el panel, sale solo el que propone la plataforma (la API lo guarda al publicar).
  const logotipo = sf.brand.logotipo ?? (sf.brand.logoUrl ? null : propuesta);
  const page = sf.page ? { ...sf.page, hero: conHoras(sf.page.hero), sections: conHoras(sf.page.sections), info: conHoras(sf.page.info) } : null;
  return { ...sf, page, papeles, brand: { ...sf.brand, logotipo, primary: papeles.noche, secondary: papeles.bloque, accent: papeles.fuerte } };
}

const DAY = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short' });
const YEAR = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', year: 'numeric' });

/** «22 abr — 9 may, 2027» o «14 feb, 2027». */
export function scheduleLabel(startsAt: string | null, endsAt: string | null, showtimes: string[] = []): string {
  if (!startsAt) return 'Fecha por anunciar';
  const days = eventDays(startsAt, endsAt);
  const first = new Date(startsAt);
  const year = YEAR.format(first);
  const clean = (s: string) => s.replace('.', '');
  if (days.length <= 1) {
    const times = showtimesLabel(showtimes);
    return `${clean(DAY.format(first))}, ${year}${times ? ` · ${times}` : ''}`;
  }
  const last = new Date(`${days[days.length - 1]}T18:00:00Z`);
  // Mismo mes: «15–16 may, 2027»; si cambia de mes: «22 abr — 9 may, 2027».
  const [d1, m1] = clean(DAY.format(first)).split(' ');
  const [d2, m2] = clean(DAY.format(last)).split(' ');
  if (m1 && m1 === m2) return `${d1}–${d2} ${m1}, ${year}`;
  return `${clean(DAY.format(first))} — ${clean(DAY.format(last))}, ${year}`;
}

/** «3 y 4 p. m.», «11 a. m. y 1 p. m.» o «6:30 p. m.»: como se dice en México. */
export function showtimesLabel(times: string[]): string {
  const parts = times
    .map((t) => t.match(/^(\d{2}):(\d{2})$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => {
      const h = Number(m[1]);
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return { text: m[2] === '00' ? `${h12}` : `${h12}:${m[2]}`, half: h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.' };
    });
  if (!parts.length) return '';
  const sameHalf = parts.every((p) => p.half === parts[0].half);
  const items = parts.map((p, i) => (sameHalf && i < parts.length - 1 ? p.text : `${p.text}\u00a0${p.half}`));
  if (items.length === 2) return items.join('\u00a0y\u00a0');
  return items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Ficha básica (sin IA) para un subdominio recién dado de alta: nunca enseña la marca de otro evento. */
export function basicPage(sf: PublicStorefront): StorefrontPage {
  const { facts } = sf;
  // Las fotos del cliente, en su orden. Sin cartel, abre la primera que aguanta ir a todo lo ancho.
  const fotos = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:'))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const deEncuadre = (k: string) => leerEncuadre(sf.assets[k]);
  const abre = sf.assets.cover ? 'cover' : (fotos.find((k) => deEncuadre(k).tipo !== 'cartel' && llenaPortada(deEncuadre(k))) ?? fotos[0]);
  const segunda = fotos.find((k) => k !== abre && deEncuadre(k).tipo !== 'cartel');
  const times = showtimesLabel(facts.showtimes ?? []);
  const many = (facts.showtimes ?? []).length > 1;
  const tickets = facts.offers.filter((o) => o.available).length;
  // Datos que la base sí sabe: sirven de sección aunque la IA todavía no haya escrito nada.
  const know = [
    times ? { icon: 'clock' as const, text: many ? `Funciones: ${times}` : `Empieza a las ${times}` } : null,
    facts.venue ? { icon: 'pin' as const, text: `${facts.venue.name}, ${facts.venue.city}` } : null,
    tickets > 1 ? { icon: 'ticket' as const, text: `${tickets} tipos de boleto` } : null,
    { icon: 'qr' as const, text: 'Entrada con código QR' },
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));
  return {
    version: 1,
    theme: { fontPair: 'moderna', surface: 'claro', hero: 'cartel', motif: 'confeti', scene: escenaDe(facts) },
    hero: {
      kicker: 'Boletos oficiales',
      titleLight: '',
      titleBold: facts.eventName,
      intro: 'Compra en línea con pago seguro y entra con el código QR desde tu celular.',
      secondaryLabel: 'Ver detalles',
      secondaryTarget: 'detalles',
      image: abre ? { asset: abre, alt: abre === 'cover' ? `Cartel de ${facts.eventName}` : `Ambiente de ${facts.eventName}` } : null,
    },
    // Respaldo sin IA (Adam, 14-12-2026: la página de respaldo se veía «chafa» con tres bloques): con lo
    // que la base sabe y verdades de la boletera alcanza para una página completa, con foto o ilustración.
    sections: [
      {
        type: 'feature',
        id: 'detalles',
        variant: 'a',
        navLabel: 'Detalles',
        title: 'Antes de ir',
        accent: 'ir',
        flip: false,
        image: segunda ? { asset: segunda, alt: `Foto de ${facts.eventName}` } : null,
        facts: know.slice(0, 4),
      },
      { type: 'tickets', id: 'boletos', navLabel: 'Boletos', title: 'Tu entrada', perks: ['Acceso con QR', 'Boleto digital en tu correo'], upcoming: [] },
      {
        type: 'band',
        id: 'plan',
        title: 'Aparta tu lugar desde hoy',
        lead: 'Tus boletos llegan a tu correo en cuanto se confirma el pago.',
        // Sin foto: lleva la ilustración de la tienda y la segunda foto queda libre para el boleto.
        image: null,
      },
      {
        type: 'arrive',
        id: 'llegar',
        navLabel: 'Cómo llegar',
        title: 'Cómo llegar',
        image: null,
        hours: '',
        transport: '',
        faq: [
          { q: '¿Cómo recibo mis boletos?', a: 'Llegan a tu correo con un código QR por boleto, en cuanto se confirma el pago.' },
          { q: '¿Tengo que imprimirlos?', a: 'No. Muestra el código QR desde tu celular en la entrada.' },
          { q: '¿Puedo usar el mismo QR dos veces?', a: 'No. Cada código QR entra una sola vez; no compartas capturas.' },
        ],
        notice: 'Compra solo en este sitio o en taquillas autorizadas. Cada QR entra una sola vez.',
      },
      { type: 'final', id: 'cierre', title: 'Nos vemos ahí' },
    ],
    seo: { title: facts.eventName, description: `Boletos oficiales de ${facts.eventName}.` },
    sources: [],
    pending: [],
  };
}

/** La foto de la portada; si la portada es un cartel, la primera foto que el cliente subió. */
function fotoDelEvento(sf: PublicStorefront, page: StorefrontPage): string | undefined {
  const portada = page.hero.image ? sf.assets[page.hero.image.asset] : undefined;
  const fotos = Object.keys(sf.assets)
    .filter((k) => k.startsWith('photo:'))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
    .map((k) => sf.assets[k]);
  return [portada, ...fotos].find((url) => url && leerEncuadre(url).tipo !== 'cartel');
}

/**
 * `EventConfig` de un tenant armado desde el panel, para las páginas que ya
 * lo usan (/boletos, pie de página, metadatos). Precios y zonas salen del
 * inventario real; el copy, de la ficha.
 */
export function eventConfigFromStorefront(sf: PublicStorefront): EventConfig {
  const page = sf.page ?? basicPage(sf);
  const tickets = page.sections.find((s) => s.type === 'tickets');
  const arrive = page.sections.find((s) => s.type === 'arrive');
  const offers = sf.facts.offers.filter((o) => o.available);
  const year = sf.facts.startsAt ? YEAR.format(new Date(sf.facts.startsAt)) : '';
  const v = sf.facts.venue;
  return {
    brand: 'auto',
    ogImage: sf.assets.cover ?? '/brand/ebt-512.png',
    foto: fotoDelEvento(sf, page),
    name: sf.facts.eventName,
    siteName: sf.severalEvents ? sf.brand.name : undefined,
    slug: sf.facts.eventSlug ?? '',
    edition: page.hero.kicker || year,
    tagline: [page.hero.titleLight, page.hero.titleBold].filter(Boolean).join(' '),
    intro: page.hero.intro,
    startsAt: sf.facts.startsAt ?? new Date().toISOString(),
    endsAt: sf.facts.endsAt ?? sf.facts.startsAt ?? new Date().toISOString(),
    scheduleLabel: scheduleLabel(sf.facts.startsAt, sf.facts.endsAt, sf.facts.showtimes),
    hoursLabel: arrive && arrive.type === 'arrive' ? arrive.hours : '',
    venue: {
      name: v?.name ?? 'Sede por anunciar',
      city: v?.city ?? '',
      state: v?.state ?? '',
      exclusivityNote: arrive && arrive.type === 'arrive' ? arrive.notice : '',
      mapsUrl: v?.mapsUrl ?? '',
    },
    producers: [],
    attractions: [],
    // «El más elegido»: el General si existe (no el más barato, que suele ser el de niños); con un solo boleto, ninguno.
    tickets: offers.map((o, i, all) => ({
      id: o.zone,
      zone: o.zone,
      name: o.name,
      price: o.price,
      blurb: o.description ?? '',
      perks:
        tickets && tickets.type === 'tickets'
          ? perksForOffer(tickets.perks, o.name, offers.map((x) => x.name))
          : [],
      featured:
        all.length > 1 &&
        i === Math.max(0, all.findIndex((x) => /general/i.test(x.name))),
    })),
  };
}

/**
 * Config del evento para cualquier página del servidor: la del código si el
 * tenant la tiene; si no, la de su ficha. Sin API responde con lo del código
 * para no romper el sitio.
 */
export async function resolveEventConfigForTenant(tenantSlug: string | null): Promise<EventConfig> {
  if (hasBuiltInHome(tenantSlug)) return resolveEventConfig(tenantSlug);
  const sf = await loadTenantStorefront(tenantSlug as string);
  return sf ? eventConfigFromStorefront(sf) : neutralEventConfig(tenantSlug as string);
}

/**
 * Nombre del sitio que se visita, para metadatos (og:site_name, títulos). Tiendas del código: su nombre; tiendas
 * armadas desde la ficha: el nombre del evento (antes salía el default del build, «Pumpkin Zone», en cualquier tienda).
 */
export async function resolveSiteNameForTenant(tenantSlug: string | null): Promise<string> {
  const event = await resolveEventConfigForTenant(tenantSlug);
  return event.brand === 'auto' ? event.siteName ?? event.name : resolveEventConfig(tenantSlug).name;
}

/** Sin API: datos neutros de ExperienceBT, nunca la marca de otro evento (capataz §2j). */
export function neutralEventConfig(tenantSlug: string): EventConfig {
  const name = tenantSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const now = new Date().toISOString();
  return {
    brand: 'auto',
    ogImage: '/brand/ebt-512.png',
    name,
    slug: '',
    edition: '',
    tagline: 'Boletos oficiales',
    intro: '',
    startsAt: now,
    endsAt: now,
    scheduleLabel: 'Fecha por anunciar',
    hoursLabel: '',
    venue: { name: 'Sede por anunciar', city: '', state: '', exclusivityNote: '', mapsUrl: '' },
    producers: [],
    attractions: [],
    tickets: [],
  };
}
