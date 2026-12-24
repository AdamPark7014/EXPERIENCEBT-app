import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  SALE_MODE_META_KEY,
  eventSaleMode,
  readSeatMap,
  saleZonesFromMap,
  validateEventSeatMap,
  type EventSaleMode,
  type SeatMapData,
} from '@boletera/shared';
import { EVENT_VENUE_SHAPES, generateEventMap, type EventVenueShape, type EventZoneInput } from '@boletera/venue-engine';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmClientService } from '../llm/llm-client.service';
import { askMapChoice, fichaDe, mergeChoice, momentoDe, VISTA_3D, type EventMapChoice, type UsoIa, type Vista3DMeta } from './map-ficha';

export { heuristicPlacement, mergeChoice, momentoDe, type EventMapChoice } from './map-ficha';

/** Usuario del token (solo lo que se revisa aquí). */
export type MapActor = { role?: string; organizationId?: string | null };

type OfferRow = {
  id: string;
  zone: string;
  name: string;
  description: string | null;
  basePrice: Prisma.Decimal;
  totalQuantity: number;
  remainingQuantity: number;
  isAvailable: boolean;
};

@Injectable()
export class EventMapStudioService {
  private readonly logger = new Logger(EventMapStudioService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmClientService,
  ) {}

  private async loadEvent(eventId: string, actor: MapActor) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        startsAt: true,
        organizationId: true,
        metadata: true,
        venueId: true,
        venue: { select: { id: true, name: true, city: true } },
        offers: {
          select: {
            id: true,
            zone: true,
            name: true,
            description: true,
            basePrice: true,
            totalQuantity: true,
            remainingQuantity: true,
            isAvailable: true,
          },
          orderBy: { basePrice: 'desc' },
        },
        seatMap: { select: { id: true, layoutId: true, snapshotData: true, publishedAt: true } },
        organization: { select: { tenantTheme: { select: { primaryColor: true, accentColor: true, wordmark: true } } } },
      },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');
    if (actor.role !== 'SUPER_ADMIN' && actor.organizationId !== event.organizationId) {
      throw new ForbiddenException('Este evento es de otro cliente');
    }
    return event;
  }

  private accentOf(event: Awaited<ReturnType<EventMapStudioService['loadEvent']>>): string | null {
    const t = event.organization?.tenantTheme;
    return t?.accentColor || t?.primaryColor || null;
  }

  /** Estado para el panel: modo de venta, mapa publicado y si cada zona lleva a su boleto. */
  async state(eventId: string, actor: MapActor) {
    const event = await this.loadEvent(eventId, actor);
    const map = readSeatMap(event.seatMap?.snapshotData);
    const offers = event.offers.map((o) => ({ ...o, basePrice: o.basePrice.toString() }));
    return {
      eventId: event.id,
      saleMode: eventSaleMode(event),
      map,
      zones: map ? saleZonesFromMap(map, offers) : [],
      check: map ? validateEventSeatMap(map, offers) : null,
      accent: this.accentOf(event),
      ai: this.llm.isConfigured(),
      offers: offers.map((o) => ({ id: o.id, zone: o.zone, name: o.name, basePrice: o.basePrice, totalQuantity: o.totalQuantity })),
    };
  }

  /**
   * Arma el mapa con IA desde los boletos del evento. Sin `save` solo previsualiza; con `save`
   * lo publica en el evento y enciende el modo «mapa».
   */
  async generate(eventId: string, actor: MapActor, input: { note?: string; shape?: string; save?: boolean }) {
    const event = await this.loadEvent(eventId, actor);
    const offers = event.offers.filter((o) => o.totalQuantity > 0);
    if (!offers.length) {
      throw new BadRequestException('El evento no tiene boletos: da de alta al menos uno para armar su mapa.');
    }
    const context = [event.title, event.category, event.venue?.name, event.description, input.note]
      .filter(Boolean)
      .join(' · ');

    let mode: 'ai' | 'heuristic' = 'heuristic';
    let aiError: string | undefined;
    let raw: unknown = null;
    let uso: UsoIa | undefined;
    if (this.llm.isConfigured()) {
      try {
        const lugar = await this.vista3D(event.venueId);
        const got = await askMapChoice(this.llm, 'ebt-mapa-evento', {
          evento: {
            nombre: event.title,
            tipo: event.category,
            recinto: [event.venue?.name, event.venue?.city].filter(Boolean).join(', '),
            // El recinto ya tiene su 3D en el catálogo: la IA parte de ahí en vez de adivinar.
            ...(lugar ? { recinto3D: lugar } : {}),
            descripcion: (event.description ?? '').slice(0, 600),
            indicaciones: (input.note ?? '').slice(0, 400),
          },
          boletos: offers.map((o) => ({
            zone: o.zone,
            nombre: o.name,
            detalle: (o.description ?? '').slice(0, 160),
            precio: Number(o.basePrice),
            cantidad: o.totalQuantity,
          })),
        });
        raw = got.data;
        uso = got.uso;
        mode = 'ai';
      } catch (err) {
        aiError = (err as Error).message;
        this.logger.warn(`Mapa del evento con IA falló, uso heurística: ${aiError}`);
      }
    }
    const choice = mergeChoice(raw, offers, context);
    if (input.shape && EVENT_VENUE_SHAPES.includes(input.shape as EventVenueShape)) {
      choice.shape = input.shape as EventVenueShape;
      choice.ficha = fichaDe(choice.shape, choice.ficha ?? {}, context).ficha;
    }

    const { mapData } = this.draw(event, offers, choice);
    const plain = event.offers.map((o) => ({ ...o, basePrice: o.basePrice.toString() }));
    const check = validateEventSeatMap(mapData, plain);

    let saved = false;
    if (input.save) {
      if (!check.ok) throw new BadRequestException(check.problems.join(' '));
      await this.publish(event, mapData);
      saved = true;
    }
    return {
      mode,
      ...(aiError ? { aiError } : {}),
      ...(uso ? { uso } : {}),
      choice,
      map: mapData,
      zones: saleZonesFromMap(mapData, plain),
      check,
      saved,
      saleMode: saved ? ('map' as EventSaleMode) : eventSaleMode(event),
    };
  }

  /**
   * Publica el acomodo que el admin aprobó en la vista previa (forma y lugar de cada boleto). El
   * plano se vuelve a dibujar aquí: el motor es determinista, así que sale idéntico a la vista previa
   * sin mandar miles de butacas por la red.
   */
  async save(eventId: string, actor: MapActor, rawChoice: unknown) {
    const event = await this.loadEvent(eventId, actor);
    const offers = event.offers.filter((o) => o.totalQuantity > 0);
    if (!offers.length) throw new BadRequestException('El evento no tiene boletos.');
    const choice = mergeChoice(rawChoice, offers, event.title);
    const { mapData } = this.draw(event, offers, choice);
    const plain = event.offers.map((o) => ({ ...o, basePrice: o.basePrice.toString() }));
    const check = validateEventSeatMap(mapData, plain);
    if (!check.ok) throw new BadRequestException(check.problems.join(' '));
    await this.publish(event, mapData);
    return this.state(eventId, actor);
  }

  /** Forma y entorno que ya tiene el recinto en su vista 3D (la copia el alta desde el catálogo). */
  private async vista3D(venueId: string) {
    const row = await this.prisma.venueLayout.findFirst({ where: { venueId, name: VISTA_3D, isActive: false }, select: { metadata: true } });
    const c = (row?.metadata as unknown as Vista3DMeta | undefined)?.choice;
    return c ? { shape: c.shape, entorno: c.ficha?.entorno ?? 'ninguno' } : null;
  }

  private draw(
    event: Awaited<ReturnType<EventMapStudioService['loadEvent']>>,
    offers: OfferRow[],
    choice: EventMapChoice,
  ) {
    const prices = [...new Set(offers.map((o) => Number(o.basePrice)))].sort((a, b) => b - a);
    const zones: EventZoneInput[] = choice.zones.map((z) => {
      const offer = offers.find((o) => o.zone === z.zone)!;
      return {
        zone: offer.zone,
        name: offer.name,
        capacity: offer.totalQuantity,
        seated: z.seated,
        position: z.position,
        priceRank: prices.indexOf(Number(offer.basePrice)) + 1,
      };
    });
    return generateEventMap(
      { shape: choice.shape, zones, ficha: choice.ficha && { ...choice.ficha, lugares: zones.reduce((n, z) => n + z.capacity, 0), momento: momentoDe(event.startsAt) } },
      { accent: this.accentOf(event), second: event.organization?.tenantTheme?.primaryColor, idPrefix: event.slug.slice(0, 24) },
    );
  }

  private async publish(
    event: Awaited<ReturnType<EventMapStudioService['loadEvent']>>,
    mapData: SeatMapData,
  ) {
    const json = mapData as unknown as Prisma.InputJsonValue;
    await this.prisma.$transaction(async (tx) => {
      // El mapa del evento vive en su propio layout (inactivo): no reemplaza el plano del recinto.
      const layout = await tx.venueLayout.create({
        data: {
          venueId: event.venueId,
          name: `Mapa de ${event.title}`.slice(0, 120),
          mapData: json,
          metadata: { source: 'ebt-mapa-evento', eventId: event.id } as Prisma.InputJsonValue,
          isActive: false,
        },
        select: { id: true },
      });
      await tx.eventSeatMap.upsert({
        where: { eventId: event.id },
        create: { eventId: event.id, layoutId: layout.id, snapshotData: json },
        update: { layoutId: layout.id, snapshotData: json, publishedAt: new Date() },
      });
      await tx.event.update({
        where: { id: event.id },
        data: { metadata: withSaleMode(event.metadata, 'map') },
      });
    });
  }

  /** Cambia el modo de venta. «map» exige un mapa publicado y válido; «general» no borra el mapa. */
  async setMode(eventId: string, actor: MapActor, mode: EventSaleMode) {
    if (mode !== 'general' && mode !== 'map') throw new BadRequestException('Modo inválido');
    const event = await this.loadEvent(eventId, actor);
    if (mode === 'map') {
      const map = readSeatMap(event.seatMap?.snapshotData);
      const plain = event.offers.map((o) => ({ ...o, basePrice: o.basePrice.toString() }));
      const check = validateEventSeatMap(map, plain);
      if (!map || !check.ok) {
        throw new BadRequestException(
          map ? check.problems.join(' ') : 'Primero arma el mapa del evento.',
        );
      }
    }
    await this.prisma.event.update({
      where: { id: event.id },
      data: { metadata: withSaleMode(event.metadata, mode) },
    });
    return this.state(eventId, actor);
  }
}

function withSaleMode(metadata: unknown, mode: EventSaleMode): Prisma.InputJsonValue {
  const base =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};
  return { ...base, [SALE_MODE_META_KEY]: mode } as Prisma.InputJsonValue;
}
