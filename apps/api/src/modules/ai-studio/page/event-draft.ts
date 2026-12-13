/**
 * Evento en borrador desde el pedido del cliente (Adam, 13-12-2026: «tenemos un evento el 30 de agosto de 2027,
 * dos funciones a las 3 y 4 p.m., en tal dirección… y con ese simple prompt generar la página»).
 *
 * Si el cliente todavía no tiene evento en la base, el estudio lee del pedido y de los links solo lo que viene
 * escrito (fecha, funciones, sede, dirección, precios) y deja el evento en BORRADOR con su sede. Así la página
 * deja de decir «Fecha por anunciar» y «Sede por anunciar», y el botón «Cómo llegar» abre el mapa real.
 * Nada se inventa: lo que falta queda en «Revisar antes de publicar». Nunca toca un evento que ya existe.
 */
import type { Prisma } from '@prisma/client';

export const MX_TZ = 'America/Mexico_City';

/** Lo que la IA saca del pedido: plano y sin `anyOf` (la Puerta IA corta gramáticas grandes). */
export type ExtractedEvent = {
  title: string;
  date: string;
  showtimes: string[];
  durationMinutes: number;
  venueName: string;
  address: string;
  city: string;
  state: string;
  category: string;
  prices: { name: string; price: number }[];
};

const CATEGORIES = ['MUSIC', 'SPORTS', 'THEATER', 'COMEDY', 'CONFERENCE', 'WORKSHOP', 'FESTIVAL', 'FAMILY', 'STANDUP', 'CINEMA', 'OTHER'];

export const EXTRACT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'date', 'showtimes', 'durationMinutes', 'venueName', 'address', 'city', 'state', 'category', 'prices'],
  properties: {
    title: { type: 'string', description: 'Nombre del evento si viene escrito; si no, cadena vacía.' },
    date: { type: 'string', description: 'Fecha del evento en formato AAAA-MM-DD; cadena vacía si no viene.' },
    showtimes: { type: 'array', items: { type: 'string' }, description: 'Horas de inicio de cada función en 24 h HH:MM, en orden.' },
    durationMinutes: { type: 'integer', description: 'Duración de cada función en minutos si viene escrita; 0 si no.' },
    venueName: { type: 'string' },
    address: { type: 'string', description: 'Calle y número o referencia; cadena vacía si no viene.' },
    city: { type: 'string' },
    state: { type: 'string' },
    category: { type: 'string', enum: CATEGORIES },
    prices: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'price'],
        properties: { name: { type: 'string' }, price: { type: 'number' } },
      },
      description: 'Solo precios escritos con cantidad en pesos. Vacío si no hay.',
    },
  },
};

export const EXTRACT_SYSTEM_PROMPT = [
  'Lees el pedido de un organizador de eventos en México y sacas solo los datos que vienen escritos.',
  'No inventes nada: si un dato no viene, deja cadena vacía, 0 o lista vacía.',
  '«3 p.m.» o «a las 3 de la tarde» es 15:00; «4 y 6» después de «p.m.» son 16:00 y 18:00.',
  'Si dice el día y el mes sin año, usa el próximo año en que esa fecha aún no pase respecto a la fecha de hoy que se te da.',
  'La sede es el nombre del lugar (auditorio, teatro, parque); la ciudad y el estado salen del texto o del link del mapa.',
  'Categoría: FAMILY para shows infantiles o familiares (payasos, magia, circo), MUSIC para conciertos, SPORTS para torneos,',
  'FESTIVAL para ferias o festivales, THEATER para teatro, STANDUP para comedia en vivo, WORKSHOP para catas y talleres, OTHER si no encaja.',
].join('\n');

export type MapsInfo = { query: string; lat: number | null; lng: number | null; url: string };

/** Lee un link de Google Maps sin descargarlo: búsqueda (`query=`/`q=`), lugar (`/place/Nombre/`) o coordenadas (`@lat,lng`). */
export function parseMapsLink(raw: string): MapsInfo | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '');
  const isMaps = /(^|\.)google\.[a-z.]+$/.test(host) ? u.pathname.startsWith('/maps') : /^maps\.google\.|^maps\.app\.goo\.gl$|^goo\.gl$/.test(host);
  if (!isMaps) return null;
  const q = u.searchParams.get('query') ?? u.searchParams.get('q') ?? u.searchParams.get('destination') ?? '';
  const place = u.pathname.match(/\/maps\/place\/([^/]+)/)?.[1] ?? '';
  const at = u.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const ll = (u.searchParams.get('ll') ?? '').match(/^(-?\d+\.\d+),(-?\d+\.\d+)$/);
  const coords = at ?? ll;
  const query = decodeURIComponent((q || place).replace(/\+/g, ' ')).trim();
  return {
    query,
    lat: coords ? Number(coords[1]) : null,
    lng: coords ? Number(coords[2]) : null,
    url: u.toString(),
  };
}

/** `2027-08-30` + `15:00` en hora del centro de México (UTC−6 todo el año desde 2022). */
export function mxInstant(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const t = /^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, '0') : '12:00';
  const d = new Date(`${date}T${t}:00-06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function cleanShowtimes(list: string[]): string[] {
  const ok = list
    .map((s) => s.trim().match(/^(\d{1,2}):(\d{2})$/))
    .filter((m): m is RegExpMatchArray => Boolean(m) && Number(m![1]) < 24 && Number(m![2]) < 60)
    .map((m) => `${m[1].padStart(2, '0')}:${m[2]}`);
  return [...new Set(ok)].sort();
}

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Lo que se va a crear, calculado sin base de datos (para probarlo sin Prisma). */
export type EventDraftPlan = {
  venue: Prisma.VenueUncheckedCreateInput;
  event: Omit<Prisma.EventUncheckedCreateInput, 'venueId'>;
  offers: Omit<Prisma.OfferUncheckedCreateInput, 'eventId'>[];
  pending: string[];
};

export function planEventDraft(input: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  extracted: ExtractedEvent;
  maps: MapsInfo | null;
  now?: Date;
}): EventDraftPlan | null {
  const { extracted: x, maps } = input;
  const times = cleanShowtimes(x.showtimes);
  const startsAt = mxInstant(x.date, times[0] ?? '');
  // Sin fecha no se crea nada: el evento lo da de alta el cliente con su fecha.
  if (!startsAt) return null;
  if (startsAt.getTime() < (input.now ?? new Date()).getTime()) return null;

  const pending: string[] = [];
  const duration = x.durationMinutes > 0 && x.durationMinutes <= 24 * 60 ? x.durationMinutes : 0;
  if (!duration) pending.push('Duración de cada función (se tomó 1 hora para calcular la salida)');
  if (!times.length) pending.push('Hora de inicio (se dejó a las 12:00)');
  const lastStart = mxInstant(x.date, times[times.length - 1] ?? '') ?? startsAt;
  const endsAt = new Date(lastStart.getTime() + (duration || 60) * 60_000);

  const venueName = x.venueName.trim() || maps?.query.split(',')[0]?.trim() || '';
  if (!venueName) pending.push('Nombre de la sede');
  const city = x.city.trim();
  const state = x.state.trim();
  if (!x.address.trim() && !maps) pending.push('Dirección exacta de la sede');
  const stamp = startsAt.toISOString().slice(0, 10);
  const base = slugify(`${input.orgSlug}-${stamp}`) || `evento-${stamp}`;
  const suffix = Date.now().toString(36).slice(-4);

  const venue: Prisma.VenueUncheckedCreateInput = {
    organizationId: input.orgId,
    name: venueName || 'Sede por confirmar',
    slug: `${slugify(venueName || 'sede')}-${suffix}`,
    address: x.address.trim() || (maps?.query ?? ''),
    city,
    state,
    country: 'MX',
    latitude: maps?.lat ?? null,
    longitude: maps?.lng ?? null,
    timezone: MX_TZ,
    totalCapacity: 0,
    website: maps?.url ?? null,
  };
  const category = CATEGORIES.includes(x.category) ? x.category : 'OTHER';
  const event: Omit<Prisma.EventUncheckedCreateInput, 'venueId'> = {
    organizationId: input.orgId,
    slug: `${base}-${suffix}`,
    title: x.title.trim() || input.orgName,
    category: category as Prisma.EventUncheckedCreateInput['category'],
    startsAt,
    endsAt,
    timezone: MX_TZ,
    durationMinutes: duration || null,
    status: 'DRAFT',
    totalCapacity: 0,
    metadata: { showtimes: times, source: 'ia-pedido', mapsUrl: maps?.url ?? null },
  };

  // Precios escritos: un boleto por precio y por función, en pausa (el cliente pone cupo y abre la venta).
  const offers: Omit<Prisma.OfferUncheckedCreateInput, 'eventId'>[] = [];
  const prices = x.prices.filter((p) => p.price > 0 && p.price < 1_000_000).slice(0, 4);
  if (!prices.length) pending.push('Precios de los boletos');
  const slots = times.length ? times : [''];
  for (const t of slots) {
    for (const p of prices) {
      offers.push({
        name: [p.name.trim() || 'General', t && slots.length > 1 ? `· función ${t}` : ''].filter(Boolean).join(' '),
        zone: slugify(`${p.name || 'general'}-${t || 'unica'}`) || `boleto-${offers.length + 1}`,
        basePrice: p.price,
        totalQuantity: 0,
        remainingQuantity: 0,
        startDate: input.now ?? new Date(),
        endDate: mxInstant(x.date, t) ?? startsAt,
        isAvailable: false,
      });
    }
  }
  if (prices.length) pending.push('Cupo de cada boleto y abrir la venta (los boletos quedaron en pausa)');
  return { venue, event, offers, pending };
}
