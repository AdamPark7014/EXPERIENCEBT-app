/**
 * Evento en borrador desde el pedido del cliente (Adam, 13-12-2026: «tenemos un evento el 30 de agosto de 2027,
 * dos funciones a las 3 y 4 p.m., en tal dirección… y con ese simple prompt generar la página»).
 *
 * Si el cliente todavía no tiene evento en la base, el estudio lee del pedido y de los links solo lo que viene
 * escrito (fecha, funciones, sede, dirección, precios) y deja el evento en BORRADOR con su sede. Así la página
 * deja de decir «Fecha por anunciar» y «Sede por anunciar», y el botón «Cómo llegar» abre el mapa real.
 * Nada se inventa: lo que falta queda en «Revisar antes de publicar». Nunca toca un evento que ya existe.
 */
import { SHOW_CATEGORIES, cleanShowtimes, mxInstant, type ShowInput } from '../../../common/show-plan';

export { cleanShowtimes, mxInstant, slugify } from '../../../common/show-plan';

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

const CATEGORIES = [...SHOW_CATEGORIES];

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

/**
 * Lo que el pedido dice, ya como alta de evento (sin base de datos). `null` si no trae una fecha futura: sin fecha no
 * se crea nada y el cliente da de alta el evento desde el panel. Boletos con su precio y cupo 0 (en pausa).
 */
export function planEventDraft(input: {
  orgName: string;
  extracted: ExtractedEvent;
  maps: MapsInfo | null;
  now?: Date;
}): { show: ShowInput; pending: string[] } | null {
  const { extracted: x, maps } = input;
  const times = cleanShowtimes(x.showtimes);
  const first = mxInstant(x.date, times[0] ?? '');
  if (!first || first.getTime() < (input.now ?? new Date()).getTime()) return null;

  const pending: string[] = [];
  if (!(x.durationMinutes > 0)) pending.push('Duración de cada función (se tomó 1 hora)');
  if (!times.length) pending.push('Hora de inicio (se dejó a las 12:00)');
  const venueName = x.venueName.trim() || maps?.query.split(',')[0]?.trim() || '';
  if (!venueName) pending.push('Nombre del recinto');
  if (!x.address.trim() && !maps) pending.push('Dirección exacta del recinto');
  const prices = x.prices.filter((p) => p.price > 0 && p.price < 1_000_000).slice(0, 4);
  pending.push(prices.length ? 'Cupo de cada boleto (quedaron en pausa)' : 'Precios y cupo de los boletos');

  return {
    show: {
      title: x.title.trim() || input.orgName,
      category: CATEGORIES.includes(x.category as (typeof CATEGORIES)[number]) ? x.category : 'OTHER',
      date: x.date,
      showtimes: times,
      durationMinutes: x.durationMinutes > 0 ? x.durationMinutes : null,
      venue: {
        name: venueName || 'Recinto por confirmar',
        address: x.address.trim() || maps?.query || '',
        city: x.city.trim(),
        state: x.state.trim(),
        mapsUrl: maps?.url ?? null,
        latitude: maps?.lat ?? null,
        longitude: maps?.lng ?? null,
      },
      tickets: prices.map((p) => ({ name: p.name.trim() || 'General', price: p.price, quantity: 0 })),
      source: 'ia-pedido',
    },
    pending,
  };
}
