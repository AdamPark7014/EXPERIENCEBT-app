import { eventDays, inferScene, type StorefrontEventFacts, type StorefrontPage } from '@boletera/shared';
import { SERVER_API_BASE } from './api';
import type { StorefrontSaleSettings } from './storefront-types';
import { resolveEventConfig, type EventConfig } from './event-config';

/**
 * Página de venta armada desde el panel (ficha de la IA) para tenants que no
 * tienen portada propia en el código. La Feria, Pumpkin y Terror siguen con la
 * suya; cualquier otro subdominio dibuja su ficha con `components/auto/`.
 */
export type PublicStorefront = {
  page: StorefrontPage | null;
  preview: boolean;
  facts: StorefrontEventFacts;
  brand: {
    name: string;
    wordmark: string | null;
    logoUrl: string | null;
    primary: string;
    secondary: string;
    accent: string | null;
  };
  assets: Record<string, string>;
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

/** Lee la ficha pública (30 s de caché) o el borrador con `preview` (sin caché). */
export async function loadTenantStorefront(
  tenantSlug: string,
  preview?: string | null,
): Promise<PublicStorefront | null> {
  const qs = new URLSearchParams({ slug: tenantSlug });
  if (preview) qs.set('preview', preview);
  try {
    const res = await fetch(`${SERVER_API_BASE}/tenant/storefront-page?${qs.toString()}`, {
      ...(preview ? { cache: 'no-store' as const } : { next: { revalidate: 30 } }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicStorefront;
  } catch {
    return null;
  }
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
      return { text: m[2] === '00' ? `${h12}` : `${h12}:${m[2]}`, half: h < 12 ? 'a. m.' : 'p. m.' };
    });
  if (!parts.length) return '';
  const sameHalf = parts.every((p) => p.half === parts[0].half);
  const items = parts.map((p, i) => (sameHalf && i < parts.length - 1 ? p.text : `${p.text} ${p.half}`));
  return items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Ficha básica (sin IA) para un subdominio recién dado de alta: nunca enseña la marca de otro evento. */
export function basicPage(sf: PublicStorefront): StorefrontPage {
  const { facts } = sf;
  const hasCover = Boolean(sf.assets.cover);
  const photo = (n: number, alt: string) => (sf.assets[`photo:${n}`] ? { asset: `photo:${n}`, alt } : null);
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
    theme: { fontPair: 'moderna', surface: 'claro', hero: 'cartel', motif: 'confeti', scene: inferScene(`${facts.eventName} ${facts.orgName}`) },
    hero: {
      kicker: 'Boletos oficiales',
      titleLight: '',
      titleBold: facts.eventName,
      intro: 'Compra en línea con pago seguro y entra con el código QR desde tu celular.',
      secondaryLabel: 'Ver detalles',
      secondaryTarget: 'detalles',
      image: hasCover ? { asset: 'cover', alt: `Cartel de ${facts.eventName}` } : null,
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
        image: photo(0, `Ambiente de ${facts.eventName}`),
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

/**
 * `EventConfig` de un tenant armado desde el panel, para las páginas que ya
 * lo usan (/boletos, pie de página, metadatos). Precios y zonas salen del
 * inventario real; el copy, de la ficha.
 */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Beneficios que SÍ son de este boleto. La ficha trae una sola lista para
 * toda la sección y a veces viene como «General: …», «VIP: …»: cada renglón
 * con etiqueta va solo al boleto que nombra (sin la etiqueta); un boleto
 * nunca presume lo de otro. Los renglones sin etiqueta valen para todos.
 */
export function perksForOffer(perks: readonly string[], offerName: string, allNames: readonly string[]): string[] {
  const own = plain(offerName);
  const out: string[] = [];
  for (const perk of perks) {
    const match = /^([^:]{2,28}):\s*(.+)$/.exec(perk.trim());
    if (!match) {
      out.push(perk);
      continue;
    }
    const label = plain(match[1]);
    const namesSomeOffer = allNames.some((n) => plain(n).includes(label));
    if (own.includes(label)) {
      const rest = match[2].trim();
      out.push(rest.charAt(0).toUpperCase() + rest.slice(1));
    } else if (!namesSomeOffer && !looksLikeTier(label)) {
      // «Horario: 20:00» no es etiqueta de boleto: se queda tal cual.
      out.push(perk);
    }
  }
  return out;
}

const TIER_WORDS = ['general', 'preferente', 'vip', 'platino', 'oro', 'plata', 'palco', 'premium', 'meet', 'nino', 'adulto'];
const looksLikeTier = (label: string): boolean => TIER_WORDS.some((w) => label.includes(w));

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
    name: sf.facts.eventName,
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
  return event.brand === 'auto' ? event.name : resolveEventConfig(tenantSlug).name;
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
