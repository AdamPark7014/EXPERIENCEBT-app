import { Injectable, NotFoundException } from '@nestjs/common';
import { EventCategory, EventStatus, Prisma } from '@prisma/client';
import {
  eventSaleMode,
  publicSaleSettings,
  readSeatMap,
  resolveSaleStatus,
  saleZonesFromMap,
  saleBlockReason,
  saleSettingsFromMetadata,
  type SeatMapData,
} from '@boletera/shared';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isStaffRole } from '../auth/staff-roles';
import { PRICE_PHASE_SELECT, unitPrice } from '../pricing/unit-price';
import { PrismaService } from '../prisma/prisma.service';
import { parseQueueConfig } from '../virtual-queue/queue-config';
import { heredarArte } from './event-art';
import { matchesPreviewToken } from '../tenant/storefront-page.service';

type SaleWindowFields = {
  status: EventStatus;
  startsAt: Date;
  endsAt: Date | null;
  announceAt: Date | null;
  publishAt: Date | null;
  salesStartAt: Date | null;
  salesEndAt: Date | null;
  salePhases: {
    id: string;
    name: string;
    kind: 'PRESALE' | 'MEMBERS' | 'PUBLIC' | 'LAST_MINUTE' | 'DOOR';
    startsAt: Date;
    endsAt: Date;
    code: string | null;
  }[];
};

/** Zonas siempre de la más barata a la más cara: sin orden, Postgres las movía de lugar tras cada venta. */
const OFFER_ORDER = [
  { basePrice: 'asc' },
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.OfferOrderByWithRelationInput[];

/**
 * Lo que una fila pública de cartelera puede leer del evento. Lo comparten `/discovery/events` y las
 * rutas de `/search` (tendencias, recomendaciones): nunca el registro completo (ajustes del promotor, cupos internos).
 */
export const PUBLIC_EVENT_SELECT = {
  id: true,
  organizationId: true,
  slug: true,
  title: true,
  description: true,
  image: true,
  bannerImage: true,
  metadata: true,
  startsAt: true,
  endsAt: true,
  doorsAt: true,
  timezone: true,
  status: true,
  announceAt: true,
  publishAt: true,
  salesStartAt: true,
  salesEndAt: true,
  category: true,
  genre: true,
  currency: true,
  enableDynamic: true,
  maxPrice: true,
  venue: { select: { name: true, city: true, slug: true } },
  organization: { select: { name: true, slug: true } },
  offers: {
    where: { isAvailable: true },
    orderBy: OFFER_ORDER,
    select: {
      id: true,
      name: true,
      zone: true,
      basePrice: true,
      totalQuantity: true,
      soldQuantity: true,
      remainingQuantity: true,
      isAvailable: true,
    },
  },
  salePhases: PRICE_PHASE_SELECT,
} satisfies Prisma.EventSelect;

type PublicEventRecord = Prisma.EventGetPayload<{ select: typeof PUBLIC_EVENT_SELECT }>;

const CATEGORIES = new Set<string>(Object.values(EventCategory));
const PUBLIC_STATUSES: EventStatus[] = [
  EventStatus.SCHEDULED,
  EventStatus.LIVE,
  EventStatus.RESCHEDULED,
];
const SUGGEST_STATUSES: EventStatus[] = [EventStatus.SCHEDULED, EventStatus.LIVE];

type OrgScope = string | string[];

type ListParams = {
  orgId: OrgScope;
  q?: string;
  city?: string;
  category?: string;
  venueSlug?: string;
  when?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
  /** Solo eventos que no han terminado (la app de ExperienceBT, que junta a todos los clientes). */
  upcomingOnly?: boolean;
};

type PosterMetadata = { posterAspect?: string } | null;

/** Quien pide el detalle: sesión opcional y/o liga de vista previa de la ficha. */
export type DetailViewer = { user?: Pick<AuthenticatedUser, 'role' | 'organizationId' | 'eventScoped'>; previewToken?: string };

export type DetailOptions = { includeSeatMap?: boolean; viewer?: DetailViewer };

/** Columnas de la sede que la tienda muestra (web: `EventDetail.venue`). */
const PUBLIC_VENUE_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  address: true,
  city: true,
  state: true,
  country: true,
  postalCode: true,
  latitude: true,
  longitude: true,
  timezone: true,
  totalCapacity: true,
  phone: true,
  website: true,
  image: true,
} satisfies Prisma.VenueSelect;

@Injectable()
export class DiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  private orgWhere(orgId: OrgScope): string | { in: string[] } {
    return Array.isArray(orgId) ? { in: orgId } : orgId;
  }

  /** Events scheduled to be announced later must stay out of the storefront. */
  private announcedFilter(now = new Date()): Prisma.EventWhereInput {
    return { OR: [{ announceAt: null }, { announceAt: { lte: now } }] };
  }

  /** Sin fecha de fin, el evento cuenta como vigente hasta 12 h después de empezar. */
  private notEndedFilter(now = new Date()): Prisma.EventWhereInput {
    return {
      OR: [
        { endsAt: { gte: now } },
        { endsAt: null, startsAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) } },
      ],
    };
  }

  private saleStateOf(event: SaleWindowFields & { metadata?: unknown }, now = new Date()) {
    const status = resolveSaleStatus(
      {
        status: event.status,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        announceAt: event.announceAt,
        publishAt: event.publishAt,
        salesStartAt: event.salesStartAt,
        salesEndAt: event.salesEndAt,
        phases: event.salePhases,
      },
      now,
    );
    // Estado elegido por el promotor (Ventas → Venta y compra) manda sobre las fechas:
    // agotado, solo taquilla, próximamente con cuenta atrás o un aviso propio.
    const settings = saleSettingsFromMetadata(event.metadata);
    const closedBy = saleBlockReason(settings, 'WEB', now);
    return {
      state: status.state,
      canPurchase: status.canPurchase && !closedBy,
      /** Aviso del promotor para el comprador; null = usar el texto del estado. */
      message: closedBy,
      /** Solo con «Próximamente con cuenta atrás». */
      countdownTo: settings.status === 'coming_soon_countdown' ? settings.countdownTo : null,
      requiresCode: status.gatedPhases.length > 0,
      nextChangeAt: status.nextChangeAt ?? null,
      activePhase: status.activePhase
        ? { id: status.activePhase.id, name: status.activePhase.name, kind: status.activePhase.kind }
        : null,
    };
  }

  private whenRange(when?: string): { gte?: Date; lte?: Date } | undefined {
    if (!when || when === 'ALL') return undefined;
    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthEnd = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
    if (when === 'WEEK') return { gte: now, lte: weekEnd };
    if (when === 'MONTH') return { gte: now, lte: monthEnd };
    if (when === 'WEEKEND') return { gte: now, lte: weekEnd };
    return undefined;
  }

  private clampLimit(limit: number | undefined, fallback: number, max: number): number {
    if (limit == null || Number.isNaN(limit)) return fallback;
    return Math.min(Math.max(Math.trunc(limit), 1), max);
  }

  private posterAspectOf(metadata: unknown): string | undefined {
    const posterAspect = (metadata as PosterMetadata)?.posterAspect;
    return typeof posterAspect === 'string' ? posterAspect : undefined;
  }

  async listEvents(params: ListParams) {
    const range = this.whenRange(params.when);
    const from = params.from ? new Date(params.from) : range?.gte;
    const to = params.to ? new Date(params.to) : range?.lte;
    const take = this.clampLimit(params.limit, 40, 100);

    const where: Prisma.EventWhereInput = {
      organizationId: this.orgWhere(params.orgId),
      status: { in: PUBLIC_STATUSES },
      AND: [this.announcedFilter(), ...(params.upcomingOnly ? [this.notEndedFilter()] : [])],
      ...(params.city
        ? { venue: { city: { equals: params.city, mode: 'insensitive' } } }
        : {}),
      ...(params.venueSlug ? { venue: { slug: params.venueSlug } } : {}),
      ...(params.category && CATEGORIES.has(params.category)
        ? { category: params.category as EventCategory }
        : {}),
      ...(from || to
        ? {
            startsAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(params.q?.trim()
        ? {
            OR: [
              { title: { contains: params.q.trim(), mode: 'insensitive' } },
              { slug: { contains: params.q.trim(), mode: 'insensitive' } },
              { venue: { name: { contains: params.q.trim(), mode: 'insensitive' } } },
              { venue: { city: { contains: params.q.trim(), mode: 'insensitive' } } },
              { genre: { contains: params.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    let events = await this.prisma.event.findMany({
      where,
      take: params.when === 'WEEKEND' ? Math.min(take * 3, 120) : take,
      ...(params.cursor ? { skip: 1, cursor: { id: params.cursor } } : {}),
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: PUBLIC_EVENT_SELECT,
    });

    if (params.when === 'WEEKEND') {
      events = events
        // El día se decide en la zona del evento: con el servidor en UTC, el domingo a las 8 p. m. ya era lunes.
        .filter((e) =>
          /^(Fri|Sat|Sun)$/.test(e.startsAt.toLocaleDateString('en-US', { weekday: 'short', timeZone: e.timezone })),
        )
        .slice(0, take);
    }

    return (await heredarArte(this.prisma, events)).map((e) => this.toPublicRow(e));
  }

  /** Fila pública de cartelera (mismo contrato que `GET /discovery/events`). */
  toPublicRow(e: PublicEventRecord, now = new Date()) {
    // Lo que se cobra hoy en línea, no el precio guardado: fase con descuento y precio dinámico incluidos.
    const offers = e.offers.map((o) => ({ ...o, basePrice: unitPrice(e, o, { now }).unit }));
    const prices = offers.map((o) => o.basePrice).filter((n) => !Number.isNaN(n));
    const minPrice = prices.length ? Math.min(...prices) : 0;
    return {
      id: e.id,
      slug: e.slug,
      title: e.title,
      description: e.description,
      image: e.image,
      bannerImage: e.bannerImage,
      posterAspect: this.posterAspectOf(e.metadata),
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      doorsAt: e.doorsAt,
      timezone: e.timezone,
      status: e.status,
      sale: this.saleStateOf(e, now),
      salesStartAt: e.salesStartAt,
      salesEndAt: e.salesEndAt,
      category: e.category,
      genre: e.genre,
      currency: e.currency ?? 'MXN',
      minPrice,
      maxPrice: prices.length ? Math.max(...prices) : e.maxPrice != null ? Number(e.maxPrice) : null,
      venue: e.venue,
      organization: e.organization,
      offerCount: e.offers.length,
      offers: offers.map((o) => ({
        id: o.id,
        name: o.name,
        zone: o.zone,
        basePrice: o.basePrice,
        remainingQuantity: o.remainingQuantity,
        isAvailable: o.isAvailable,
      })),
    };
  }

  /**
   * Filas públicas de los eventos `ids` (en ese orden) que hoy sí se ven en la cartelera: mismos estados y
   * anuncio programado que `listEvents`. Lo usa `/search` para no devolver el registro completo.
   */
  async publicRowsByIds(orgId: OrgScope, ids: string[], now = new Date()) {
    if (!ids.length) return [];
    const events = await this.prisma.event.findMany({
      where: {
        id: { in: ids },
        organizationId: this.orgWhere(orgId),
        status: { in: PUBLIC_STATUSES },
        AND: [this.announcedFilter(now)],
      },
      select: PUBLIC_EVENT_SELECT,
    });
    const byId = new Map((await heredarArte(this.prisma, events)).map((e) => [e.id, e]));
    return ids
      .map((id) => byId.get(id))
      .filter((e): e is PublicEventRecord => Boolean(e))
      .map((e) => this.toPublicRow(e, now));
  }

  /** Lo que cualquier comprador puede ver por liga directa: todo menos borradores y anuncios programados. */
  static isPubliclyVisible(event: { status: EventStatus; announceAt: Date | null }, now = new Date()): boolean {
    if (event.status === EventStatus.DRAFT) return false;
    return event.announceAt == null || event.announceAt.getTime() <= now.getTime();
  }

  /**
   * ¿Quien pide puede ver el evento aunque no sea público? Personal de la organización del evento
   * (o superadmin) con sesión válida, o la liga de vista previa de la ficha de esa organización.
   */
  private async canPreview(organizationId: string, viewer: DetailViewer | undefined): Promise<boolean> {
    const user = viewer?.user;
    if (user && isStaffRole(user.role)) {
      if (user.role === 'SUPER_ADMIN') return true;
      if (!user.eventScoped && user.organizationId === organizationId) return true;
    }
    if (viewer?.previewToken) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { settings: true },
      });
      return matchesPreviewToken(org?.settings, viewer.previewToken);
    }
    return false;
  }

  /**
   * Detalle público del evento. Borradores y eventos con anuncio programado dan 404, salvo para el personal
   * del evento o con la liga de vista previa. `includeSeatMap: false` omite `seatMap` (pesado en móvil; la
   * app lo pide aparte en `/inventory/:eventId/map`); `saleMode` y `hasSeatMap` se calculan igual.
   */
  async getBySlug(slug: string, orgId: OrgScope, options: DetailOptions = {}) {
    const now = new Date();
    const event = await this.prisma.event.findFirst({
      where: {
        slug,
        organizationId: this.orgWhere(orgId),
      },
      include: {
        // Solo columnas públicas de la sede (sin correo interno, id externo ni cupos por tipo).
        venue: { select: PUBLIC_VENUE_SELECT },
        // Ruta pública: solo lo que la tienda muestra. Antes salía el registro completo del organizador
        // (correo, RFC, campos bancarios, comisión, KYC y ajustes) a cualquiera (12-12-2026).
        organization: {
          select: { id: true, name: true, slug: true, logoUrl: true, bannerUrl: true, verified: true },
        },
        offers: { where: { isAvailable: true }, orderBy: OFFER_ORDER },
        // Sin los asientos: un recinto grande pesa 3 MB y `?lite=1` no los usa.
        seatMap: { select: { id: true, publishedAt: true } },
        salePhases: PRICE_PHASE_SELECT,
        series: { select: { id: true, name: true, kind: true } },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (
      !DiscoveryService.isPubliclyVisible(event, now) &&
      !(await this.canPreview(event.organizationId, options.viewer))
    ) {
      // Mismo 404 que un slug inexistente: no se confirma que el borrador exista.
      throw new NotFoundException('Event not found');
    }
    const lite = options.includeSeatMap === false;
    const fullMap = lite || !event.seatMap ? null : await this.prisma.eventSeatMap.findUnique({ where: { id: event.seatMap.id } });
    const outline = await this.mapOutline(event.seatMap, fullMap?.snapshotData);
    const saleMode = eventSaleMode({ metadata: event.metadata, seatMap: { snapshotData: outline } });
    const hasSeatMap = Boolean(outline);
    const zonas = outline ? saleZonesFromMap(outline, event.offers.map((o) => ({ ...o, basePrice: Number(o.basePrice) }))) : [];
    const { seatMap: _ref, salePhases, ...rest } = (await heredarArte(this.prisma, [event]))[0]!;
    return {
      ...rest,
      // Sin el código: es el secreto que abre la preventa.
      salePhases: salePhases.map(({ code, ...phase }) => ({ ...phase, requiresCode: Boolean(code) })),
      // `basePrice` es lo que se cobra hoy en línea. El precio en efectivo es de taquilla.
      offers: rest.offers.map(({ cashPrice: _cash, ...o }) => ({ ...o, basePrice: unitPrice(event, o, { now }).unit })),
      ...(lite ? {} : { seatMap: fullMap }),
      posterAspect: this.posterAspectOf(event.metadata),
      sale: this.saleStateOf(event, now),
      queueEnabled: parseQueueConfig(event.metadata).enabled,
      /** «map» si el evento vende también por zonas en su mapa (opcional); si no, acceso general. */
      saleMode,
      /** Hay mapa publicado y legible (aunque se haya omitido `seatMap` con `?lite=1`). */
      hasSeatMap,
      /** `Offer.zone` de los accesos que aparecen en el mapa: la tienda ofrece «Ver desde aquí» sin bajar el mapa. */
      mapZones: zonas.map((z) => z.zone),
      /** Las mismas zonas con su nombre, color y tipo: la portada las lista completas antes de bajar el mapa. */
      saleZones: zonas.map(({ zone, offerId, name, color, kind }) => ({ zone, offerId, name, color, kind })),
      /** Lo público de Ventas → Venta y compra (SEO, píxeles, textos legales, tope por compra). */
      storefront: publicSaleSettings(event.metadata),
    };
  }

  /** Mapa sin sus miles de asientos (uno por sección), por id y fecha de publicación. */
  private readonly outlines = new Map<string, { version: number; outline: SeatMapData | null }>();

  private async mapOutline(
    ref: { id: string; publishedAt: Date } | null,
    snapshot?: unknown,
  ): Promise<SeatMapData | null> {
    if (!ref) return null;
    const version = ref.publishedAt.getTime();
    const hit = this.outlines.get(ref.id);
    if (hit && hit.version === version) return hit.outline;
    const raw =
      snapshot ??
      (await this.prisma.eventSeatMap.findUnique({ where: { id: ref.id }, select: { snapshotData: true } }))?.snapshotData;
    const map = readSeatMap(raw);
    const outline = map && { ...map, sections: map.sections.map((s) => ({ ...s, seats: s.seats.slice(0, 1) })) };
    if (this.outlines.size >= 500) this.outlines.clear();
    this.outlines.set(ref.id, { version, outline });
    return outline;
  }

  /** Campos por boleto y tope por compra para el checkout; acepta id o slug del evento. */
  async checkoutFields(idOrSlug: string, orgId: OrgScope) {
    const event = await this.prisma.event.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], organizationId: this.orgWhere(orgId) },
      select: { metadata: true },
    });
    if (!event) throw new NotFoundException('Event not found');
    const pub = publicSaleSettings(event.metadata);
    return { ...pub.buyerFields, maxPerOrder: pub.maxPerOrder };
  }

  /** Lightweight typeahead rows for discovery search. */
  async suggest(params: { orgId: OrgScope; q: string; limit?: number }) {
    const q = params.q.trim();
    if (q.length < 2) return [];
    const take = this.clampLimit(params.limit, 8, 12);
    const events = await this.prisma.event.findMany({
      where: {
        organizationId: this.orgWhere(params.orgId),
        status: { in: SUGGEST_STATUSES },
        AND: [this.announcedFilter()],
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
          { venue: { name: { contains: q, mode: 'insensitive' } } },
          { venue: { city: { contains: q, mode: 'insensitive' } } },
          { genre: { contains: q, mode: 'insensitive' } },
        ],
      },
      take,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        slug: true,
        title: true,
        startsAt: true,
        category: true,
        venue: { select: { name: true, city: true } },
      },
    });
    return events.map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      startsAt: e.startsAt,
      category: e.category,
      venue: e.venue,
      subtitle: [e.venue?.name, e.venue?.city].filter(Boolean).join(' · '),
    }));
  }

  async facets(orgId: OrgScope) {
    const events = await this.prisma.event.findMany({
      where: {
        organizationId: this.orgWhere(orgId),
        status: { in: SUGGEST_STATUSES },
        AND: [this.announcedFilter()],
      },
      select: {
        category: true,
        venue: { select: { city: true } },
      },
      take: 2000,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });

    const cityMap = new Map<string, number>();
    const categoryMap = new Map<string, number>();
    for (const e of events) {
      const city = e.venue?.city?.trim();
      if (city) cityMap.set(city, (cityMap.get(city) ?? 0) + 1);
      if (e.category) categoryMap.set(e.category, (categoryMap.get(e.category) ?? 0) + 1);
    }

    return {
      cities: Array.from(cityMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      categories: Array.from(categoryMap.entries())
        .map(([key, count]) => ({ key, count }))
        .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    };
  }

  async listVenues(params: { orgId: OrgScope; limit?: number; city?: string }) {
    const take = this.clampLimit(params.limit, 24, 60);
    const venues = await this.prisma.venue.findMany({
      where: {
        organizationId: this.orgWhere(params.orgId),
        ...(params.city
          ? { city: { equals: params.city, mode: 'insensitive' } }
          : {}),
        events: {
          some: {
            status: { in: SUGGEST_STATUSES },
            AND: [this.announcedFilter()],
          },
        },
      },
      take,
      orderBy: { events: { _count: 'desc' } },
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        state: true,
        address: true,
        image: true,
        _count: {
          select: {
            events: {
              where: {
                status: { in: SUGGEST_STATUSES },
                AND: [this.announcedFilter()],
              },
            },
          },
        },
      },
    });

    return venues.map((v) => ({
      id: v.id,
      slug: v.slug,
      name: v.name,
      city: v.city,
      state: v.state,
      address: v.address,
      image: v.image,
      eventCount: v._count.events,
    }));
  }

  async getVenueBySlug(slug: string, orgId: OrgScope) {
    const venue = await this.prisma.venue.findFirst({
      where: {
        slug,
        organizationId: this.orgWhere(orgId),
      },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        address: true,
        city: true,
        state: true,
        country: true,
        postalCode: true,
        latitude: true,
        longitude: true,
        phone: true,
        website: true,
        image: true,
        totalCapacity: true,
      },
    });
    if (!venue) throw new NotFoundException('Venue not found');

    const events = await this.listEvents({
      orgId,
      venueSlug: slug,
      limit: 40,
    });

    return {
      ...venue,
      eventCount: events.length,
      events,
    };
  }
}
