/**
 * Un evento con sus funciones, listo para guardar: sede real, un evento por función (todas en borrador) y sus boletos.
 *
 * Lo usan el alta de evento del panel («Nuevo evento» en la ficha del cliente) y el estudio de páginas cuando arma la
 * página de un cliente que aún no tiene evento. Es puro (sin base de datos) para poder probarlo.
 *
 * Por qué un evento por función: la compra, el cupo, el acceso y las estadísticas viven por evento; dos funciones el
 * mismo día (3 y 4 p. m.) son dos cupos distintos. Cada evento guarda en `metadata.showtimes` todas las horas del día
 * para que la página diga «30 ago, 2027 · 3 y 4 p. m.».
 */
import type { Prisma } from '@prisma/client';

export const MX_TZ = 'America/Mexico_City';

export const SHOW_CATEGORIES = [
  'MUSIC',
  'SPORTS',
  'THEATER',
  'COMEDY',
  'CONFERENCE',
  'WORKSHOP',
  'FESTIVAL',
  'FAMILY',
  'STANDUP',
  'CINEMA',
  'OTHER',
] as const;

export type ShowTicket = { name: string; price: number; quantity: number };

export type ShowInput = {
  title: string;
  description?: string | null;
  category?: string | null;
  /** AAAA-MM-DD, día de la función en hora del centro de México. */
  date: string;
  /** Horas de inicio HH:MM (24 h). Vacío = una sola función a las 12:00. */
  showtimes: string[];
  durationMinutes?: number | null;
  venue: {
    name: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    mapsUrl?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  /** Precio por boleto y cupo por función. Cupo 0 = boleto en pausa hasta que el cliente lo ponga. */
  tickets: ShowTicket[];
  source?: string;
};

export type ShowPlan = {
  venue: Omit<Prisma.VenueUncheckedCreateInput, 'organizationId' | 'slug'>;
  shows: {
    time: string;
    event: Omit<Prisma.EventUncheckedCreateInput, 'venueId' | 'organizationId'>;
    offers: Omit<Prisma.OfferUncheckedCreateInput, 'eventId'>[];
  }[];
};

const sinAcentos = (t?: string | null) => (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Zona horaria según el estado y la ciudad del recinto: 20:00 en Cancún no es 20:00 en Puebla. Lo que no se
 * reconoce queda en el centro de México. La frontera norte sigue el horario de verano de Estados Unidos.
 */
export function zonaDeRecinto(state?: string | null, city?: string | null): string {
  const estado = sinAcentos(state);
  const ciudad = sinAcentos(city);
  if (/^(ciudad |cd\.? )?juarez$/.test(ciudad) && /^(chihuahua|chih\.?)?$/.test(estado)) return 'America/Denver';
  if (/^(reynosa|matamoros|nuevo laredo|rio bravo)$/.test(ciudad) && /^(tamaulipas|tamps\.?)?$/.test(estado)) return 'America/Matamoros';
  if (/^(piedras negras|ciudad acuna|acuna)$/.test(ciudad) && /^(coahuila.*|coah\.?)?$/.test(estado)) return 'America/Matamoros';
  if (/^(baja california sur|bcs|b\.c\.s\.?)$/.test(estado)) return 'America/Mazatlan';
  if (/^(baja california( norte)?|bc|b\.c\.?)$/.test(estado)) return 'America/Tijuana';
  if (/^(quintana roo|q\.? ?roo\.?|qroo)$/.test(estado)) return 'America/Cancun';
  if (/^(sonora|son\.?)$/.test(estado)) return 'America/Hermosillo';
  if (/^(sinaloa|sin\.?)$/.test(estado)) return 'America/Mazatlan';
  // Bahía de Banderas va con Puerto Vallarta, en hora del centro.
  if (/^(nayarit|nay\.?)$/.test(estado)) return /banderas|vallarta|bucerias|sayulita/.test(ciudad) ? MX_TZ : 'America/Mazatlan';
  return MX_TZ;
}

/** Minutos que la zona lleva sobre UTC en ese instante (centro de México: −360). */
function desfase(zona: string, en: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(en).map((x) => [x.type, Number(x.value)]),
  );
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - en.getTime()) / 60_000);
}

/** `2027-08-30` + `15:00` en la hora de la zona (centro de México si no se dice otra). */
export function mxInstant(date: string, time: string, zona: string = MX_TZ): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const t = /^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, '0') : '12:00';
  const pared = new Date(`${date}T${t}:00Z`);
  if (Number.isNaN(pared.getTime())) return null;
  // Dos pasos: el primero puede caer del otro lado de un cambio de horario.
  const cerca = new Date(pared.getTime() - desfase(zona, pared) * 60_000);
  return new Date(pared.getTime() - desfase(zona, cerca) * 60_000);
}

export function cleanShowtimes(list: string[]): string[] {
  const ok = list
    .map((s) => String(s).trim().match(/^(\d{1,2}):(\d{2})$/))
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

export class ShowPlanError extends Error {}

export function planShows(input: ShowInput, opts: { orgSlug: string; now?: Date; suffix?: string }): ShowPlan {
  const now = opts.now ?? new Date();
  const times = cleanShowtimes(input.showtimes);
  const slots = times.length ? times : ['12:00'];
  const zona = zonaDeRecinto(input.venue.state, input.venue.city);
  const starts = slots.map((t) => mxInstant(input.date, t, zona));
  if (starts.some((d) => !d)) throw new ShowPlanError('La fecha debe ir como AAAA-MM-DD.');
  if (starts[0]!.getTime() < now.getTime()) throw new ShowPlanError('La fecha de la primera función ya pasó.');
  const title = input.title.trim();
  if (title.length < 2) throw new ShowPlanError('Falta el nombre del evento.');
  const venueName = input.venue.name.trim();
  if (venueName.length < 2) throw new ShowPlanError('Falta el nombre del recinto.');

  const duration = input.durationMinutes && input.durationMinutes > 0 && input.durationMinutes <= 24 * 60 ? input.durationMinutes : null;
  const category = SHOW_CATEGORIES.includes((input.category ?? '') as (typeof SHOW_CATEGORIES)[number]) ? input.category! : 'OTHER';
  const tickets = input.tickets
    .map((t) => ({ name: t.name.trim() || 'General', price: Number(t.price), quantity: Math.max(0, Math.floor(Number(t.quantity) || 0)) }))
    .filter((t) => Number.isFinite(t.price) && t.price >= 0 && t.price < 1_000_000)
    .slice(0, 8);
  const zones = new Set<string>();
  const suffix = opts.suffix ?? Date.now().toString(36).slice(-4);
  const mapsUrl = input.venue.mapsUrl?.trim() || null;

  return {
    venue: {
      name: venueName,
      address: input.venue.address?.trim() || '',
      city: input.venue.city?.trim() || '',
      state: input.venue.state?.trim() || '',
      country: 'MX',
      latitude: input.venue.latitude ?? null,
      longitude: input.venue.longitude ?? null,
      timezone: zona,
      totalCapacity: tickets.reduce((s, t) => s + t.quantity, 0),
      website: mapsUrl,
    },
    shows: slots.map((time, i) => {
      const startsAt = starts[i]!;
      const endsAt = new Date(startsAt.getTime() + (duration ?? 60) * 60_000);
      const capacity = tickets.reduce((s, t) => s + t.quantity, 0);
      return {
        time,
        event: {
          slug: slugify(`${opts.orgSlug}-${input.date}-${time.replace(':', '')}-${suffix}`),
          title,
          description: input.description?.trim() || null,
          category: category as Prisma.EventUncheckedCreateInput['category'],
          startsAt,
          endsAt,
          timezone: zona,
          durationMinutes: duration,
          status: 'DRAFT',
          totalCapacity: capacity,
          metadata: { showtimes: slots, source: input.source ?? 'panel', mapsUrl },
        },
        offers: tickets.map((t) => {
          let zone = slugify(t.name) || 'general';
          while (zones.has(`${i}:${zone}`)) zone = `${zone}-2`;
          zones.add(`${i}:${zone}`);
          return {
            name: t.name,
            zone,
            basePrice: t.price,
            totalQuantity: t.quantity,
            remainingQuantity: t.quantity,
            startDate: now,
            endDate: startsAt,
            isAvailable: t.quantity > 0,
          };
        }),
      };
    }),
  };
}

const sameText = (a: string, b: string) => slugify(a) === slugify(b);

/**
 * El recinto que el cliente ya tiene con ese nombre. Sin esto cada evento nuevo daba de alta otra vez el mismo lugar,
 * sin dirección ni mapa. Con otra dirección escrita sí es otro lugar.
 */
export async function knownVenue(
  db: Pick<Prisma.TransactionClient, 'venue'>,
  orgId: string,
  name: string,
  address?: string | null,
) {
  const venues = await db.venue.findMany({
    where: { organizationId: orgId, NOT: { address: 'Por definir' } },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      state: true,
      latitude: true,
      longitude: true,
      website: true,
      totalCapacity: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  const same = venues.filter((v) => sameText(v.name, name) && (!address?.trim() || !v.address || sameText(v.address, address)));
  return same.find((v) => v.address) ?? same[0] ?? null;
}

/** Guarda el plan dentro de una transacción. Reusa el recinto si ya existe, o la sede provisional del alta. */
export async function saveShows(
  tx: Prisma.TransactionClient,
  orgId: string,
  orgSlug: string,
  plan: ShowPlan,
): Promise<{ venueId: string; newVenue: boolean; events: { id: string; slug: string; startsAt: Date; time: string }[] }> {
  const known = await knownVenue(tx, orgId, plan.venue.name, plan.venue.address);
  const placeholder = known
    ? null
    : await tx.venue.findFirst({ where: { organizationId: orgId, address: 'Por definir' }, select: { id: true } });
  const venue = known
    ? await tx.venue.update({
        where: { id: known.id },
        // Solo se completa lo que faltaba.
        data: {
          address: known.address || plan.venue.address,
          city: known.city || plan.venue.city,
          state: known.state || plan.venue.state,
          latitude: known.latitude ?? plan.venue.latitude,
          longitude: known.longitude ?? plan.venue.longitude,
          website: known.website ?? plan.venue.website,
          totalCapacity: Math.max(known.totalCapacity, plan.venue.totalCapacity),
        },
        select: { id: true },
      })
    : placeholder
      ? await tx.venue.update({ where: { id: placeholder.id }, data: plan.venue, select: { id: true } })
      : await tx.venue.create({
          data: { ...plan.venue, organizationId: orgId, slug: `${slugify(`${orgSlug}-${plan.venue.name}`)}-${Date.now().toString(36).slice(-4)}` },
          select: { id: true },
        });
  const series = await tx.eventSeries.findFirst({ where: { organizationId: orgId }, select: { id: true }, orderBy: { createdAt: 'asc' } });
  const events: { id: string; slug: string; startsAt: Date; time: string }[] = [];
  for (const [i, show] of plan.shows.entries()) {
    const event = await tx.event.create({
      data: { ...show.event, organizationId: orgId, venueId: venue.id, ...(series ? { seriesId: series.id, seriesOrder: i + 1 } : {}) },
      select: { id: true, slug: true, startsAt: true },
    });
    for (const offer of show.offers) await tx.offer.create({ data: { ...offer, eventId: event.id } });
    events.push({ ...event, time: show.time });
  }
  return { venueId: venue.id, newVenue: !known, events };
}
