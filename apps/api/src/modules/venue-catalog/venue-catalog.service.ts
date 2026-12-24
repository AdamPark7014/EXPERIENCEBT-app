import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { SeatMapData } from '@boletera/shared';
import { applyZoneOps, generateFromPlan, listZones, mapCapacity, type ZoneOp } from '@boletera/venue-engine';
import { TenantContextService } from '../../common/tenant-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { VenueLayoutService } from '../venue-layout/venue-layout.service';
import { LlmClientService } from '../ai-studio/llm/llm-client.service';
import { readPlanImage, summarizeMap } from '../ai-studio/map/map-studio.service';
import { decodeImage } from '../ai-studio/map/plan-pixels';
import {
  briefFromZones,
  compareWithOfficial,
  officialZones,
  palco4ExternalId,
  planNotes,
  venueFields,
  withVisual,
  type Palco4Recinto,
  type Palco4Sala,
  type PlanComparison,
} from './palco4';
import { catalogName, uniqueCatalog } from './catalog-unique';
import { askMapChange, type ChatTurn } from './map-chat';
import { VISTA_3D, type Vista3DMeta } from '../ai-studio/map/map-ficha';
import { dibuja3D, hazVista3D, pide3D, respuesta3D } from './vista-3d';

/** Organización que guarda el catálogo compartido de recintos (no vende: solo plantillas). */
export const CATALOG_ORG_SLUG = 'catalogo-recintos';

/** Plano en edición: un layout apagado del mismo recinto; nada lo usa hasta que se guarda. */
const DRAFT = 'Borrador del catálogo';
/** Lo que Adam cambió a mano en el panel ya no lo pisa una importación de Palco4. */
const EDITED = ':editado';

type DraftMeta = {
  source: 'plano' | 'chat';
  notes: string[];
  warnings: string[];
  /** Plano anterior, para deshacer el último cambio. */
  previous: SeatMapData | null;
};

/** Copia de un mapa con ids propios para otro recinto. */
export function reidMap(map: SeatMapData, prefix: string): SeatMapData {
  return {
    ...map,
    sections: map.sections.map((s, i) => ({
      ...s,
      id: `${prefix}-sec-${i}`,
      seats: s.seats.map((seat, j) => ({ ...seat, id: `${prefix}-${i}-${j}` })),
    })),
  };
}

export type CatalogImportResult = {
  sala: number;
  venueId: string | null;
  name: string;
  source: 'plano' | 'zonas';
  comparison: PlanComparison;
  warnings: string[];
  read?: unknown;
  ms: number;
  error?: string;
};

@Injectable()
export class VenueCatalogService {
  private readonly logger = new Logger(VenueCatalogService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly layouts: VenueLayoutService,
    private readonly llm: LlmClientService,
    private readonly tenant: TenantContextService,
  ) {}

  /** El candado entre organizaciones sigue puesto: solo el plano del catálogo se abre a nombre del catálogo. */
  private asCatalog<T>(orgId: string, work: () => Promise<T>): Promise<T> {
    return this.tenant.run({ organizationId: orgId, privileged: false }, work);
  }

  async catalogOrgId(): Promise<string> {
    const org = await this.prisma.organization.upsert({
      where: { slug: CATALOG_ORG_SLUG },
      update: {},
      create: {
        slug: CATALOG_ORG_SLUG,
        name: 'Catálogo de recintos',
        description: 'Recintos con su plano listos para usarse en cualquier evento. Importados de Palco4 el 18-12-2026.',
        type: 'VENUE',
        email: 'recintos@experiencebt.com.mx',
        country: 'MX',
      },
      select: { id: true },
    });
    return org.id;
  }

  /** Lee el plano (o arma las zonas si no hay plano) y lo compara con lo oficial. No escribe nada. */
  async readSala(r: Palco4Recinto, s: Palco4Sala): Promise<{ mapData: SeatMapData } & Omit<CatalogImportResult, 'venueId'>> {
    const started = Date.now();
    const official = officialZones(s);
    const name = venueFields(r, s, s.aforo).name;
    if (s.png && this.llm.isConfigured()) {
      try {
        const drawn = await readPlanImage(this.llm, s.png, planNotes(r, s), {
          known: official,
          idPrefix: `p4-${s.id}`,
        });
        const comparison = compareWithOfficial(official, drawn.summary, s.aforo);
        const img = await decodeImage(s.png);
        return {
          sala: s.id,
          name,
          source: 'plano',
          mapData: drawn.mapData,
          comparison: img ? withVisual(comparison, official, drawn.read.zones, img) : comparison,
          warnings: drawn.warnings,
          read: drawn.read,
          ms: Date.now() - started,
        };
      } catch (err) {
        this.logger.warn(`Plano de la sala ${s.id} no se pudo leer: ${(err as Error).message}`);
        const fallback = this.fromZones(r, s, started);
        return { ...fallback, error: (err as Error).message };
      }
    }
    return this.fromZones(r, s, started);
  }

  private fromZones(r: Palco4Recinto, s: Palco4Sala, started: number) {
    const mapData = generateFromPlan(briefFromZones(s), { idPrefix: `p4-${s.id}` });
    return {
      sala: s.id,
      name: venueFields(r, s, s.aforo).name,
      source: 'zonas' as const,
      mapData,
      comparison: compareWithOfficial(officialZones(s), summarizeMap(mapData).summary, s.aforo),
      warnings: [],
      ms: Date.now() - started,
    };
  }

  /** Crea o actualiza el recinto del catálogo para una sala de Palco4 y guarda su mapa. */
  async importSala(r: Palco4Recinto, s: Palco4Sala): Promise<CatalogImportResult | null> {
    const orgId = await this.catalogOrgId();
    const edited = await this.prisma.venue.count({ where: { externalId: palco4ExternalId(s) + EDITED } });
    if (edited) return null;
    const got = await this.readSala(r, s);
    const capacity = got.comparison.readCapacity || s.aforo;
    const fields = { ...venueFields(r, s, capacity), name: catalogName(r) };
    const externalId = palco4ExternalId(s);
    const existing = await this.prisma.venue.findUnique({ where: { externalId }, select: { id: true } });
    const venue = existing
      ? await this.prisma.venue.update({ where: { id: existing.id }, data: fields, select: { id: true } })
      : await this.prisma.venue.create({
          data: { ...fields, externalId, organizationId: orgId, slug: await this.freeSlug(`recinto-${fields.name}`) },
          select: { id: true },
        });
    await this.asCatalog(orgId, () => this.layouts.saveMap(venue.id, orgId, got.mapData));
    // saveMap cuenta solo butacas; el aforo del recinto incluye las zonas de pie.
    await this.prisma.venue.update({ where: { id: venue.id }, data: { totalCapacity: capacity } });
    const { mapData: _drop, ...rest } = got;
    return { ...rest, venueId: venue.id };
  }

  /**
   * Deja un recinto por lugar (ver `catalog-unique.ts`). Sin `apply` solo dice qué haría. No borra un
   * recinto que tenga eventos, abonos, boletos o mapas publicados, ni los que se editaron en el panel.
   */
  async cleanCatalog(recintos: Palco4Recinto[], apply: boolean) {
    const orgId = await this.catalogOrgId();
    const { groups, excluded } = uniqueCatalog(recintos);
    const drops = [
      ...groups.flatMap((g) => g.drop.map((d) => ({ ...d, into: catalogName(g.keep.r) }))),
      ...excluded.map((d) => ({ ...d, into: null })),
    ];
    const rows = await this.prisma.venue.findMany({
      where: { organizationId: orgId, externalId: { startsWith: 'palco4-sala-' } },
      select: {
        id: true,
        externalId: true,
        name: true,
        totalCapacity: true,
        _count: { select: { events: true, seasonPasses: true, eventSeries: true } },
      },
    });
    const byId = new Map(rows.map((v) => [v.externalId!, v]));
    const removed: { sala: number; name: string; capacity: number; into: string | null; reason: string }[] = [];
    const blocked: { sala: number; name: string; why: string }[] = [];
    const renamed: { from: string; to: string }[] = [];
    const ids: string[] = [];
    for (const d of drops) {
      const v = byId.get(palco4ExternalId(d.s));
      if (!v) continue;
      const used =
        v._count.events + v._count.seasonPasses + v._count.eventSeries ||
        (await this.prisma.eventSeatMap.count({ where: { layout: { venueId: v.id } } })) ||
        (await this.prisma.ticket.count({ where: { seat: { section: { layout: { venueId: v.id } } } } }));
      if (used) {
        blocked.push({ sala: d.s.id, name: v.name, why: 'lo usa un evento' });
        continue;
      }
      ids.push(v.id);
      removed.push({ sala: d.s.id, name: v.name, capacity: v.totalCapacity, into: d.into, reason: d.reason });
    }
    const missing: string[] = [];
    const updates: { id: string; name: string }[] = [];
    for (const g of groups) {
      const v = byId.get(palco4ExternalId(g.keep.s));
      const name = catalogName(g.keep.r);
      if (!v) {
        if (!byId.has(palco4ExternalId(g.keep.s) + EDITED)) missing.push(`${name} (sala ${g.keep.s.id})`);
      } else if (v.name !== name) {
        updates.push({ id: v.id, name });
        renamed.push({ from: v.name, to: name });
      }
    }
    if (apply) {
      await this.prisma.$transaction(
        async (tx) => {
          for (const u of updates) await tx.venue.update({ where: { id: u.id }, data: { name: u.name } });
          if (ids.length) await tx.venue.deleteMany({ where: { id: { in: ids }, organizationId: orgId } });
        },
        { maxWait: 10_000, timeout: 120_000 },
      );
    }
    return {
      before: rows.length,
      after: rows.length - ids.length,
      removed,
      renamed,
      blocked,
      missing,
      doubts: groups.filter((g) => g.doubt).map((g) => ({ name: catalogName(g.keep.r), sala: g.keep.s.id, doubt: g.doubt! })),
    };
  }

  private async freeSlug(base: string) {
    const root =
      base
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'recinto';
    for (let i = 1; i < 200; i++) {
      const slug = i === 1 ? root : `${root}-${i}`;
      const taken = await this.prisma.venue.findUnique({ where: { slug }, select: { id: true } });
      if (!taken) return slug;
    }
    return `${root}-${Date.now().toString(36)}`;
  }

  /** Busca en el catálogo por nombre o ciudad. */
  async search(q: string | undefined, take = 12) {
    const orgId = await this.catalogOrgId();
    const text = (q ?? '').trim();
    return this.prisma.venue.findMany({
      where: {
        organizationId: orgId,
        ...(text
          ? {
              OR: [
                { name: { contains: text, mode: 'insensitive' as const } },
                { city: { contains: text, mode: 'insensitive' as const } },
                { state: { contains: text, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      select: { id: true, name: true, address: true, city: true, state: true, totalCapacity: true, latitude: true, longitude: true },
      orderBy: { name: 'asc' },
      take: Math.max(1, Math.min(200, take)),
    });
  }

  /** Datos del recinto del catálogo para dar de alta el evento (nombre, dirección, coordenadas). */
  async catalogVenue(id: string) {
    const orgId = await this.catalogOrgId();
    const v = await this.prisma.venue.findFirst({
      where: { id, organizationId: orgId },
      select: { id: true, name: true, address: true, city: true, state: true, latitude: true, longitude: true, totalCapacity: true },
    });
    if (!v) throw new NotFoundException('Ese recinto no está en el catálogo.');
    return v;
  }

  /** Copia el plano del recinto del catálogo al recinto del cliente (no se comparten butacas entre clientes). */
  async copyLayoutTo(catalogVenueId: string, venueId: string, organizationId: string) {
    const orgId = await this.catalogOrgId();
    const source = await this.asCatalog(orgId, () => this.layouts.getActiveLayout(catalogVenueId, orgId));
    const mapData = source.layout.mapData as SeatMapData;
    if (!mapData?.sections?.length) return;
    const vista = await this.vista3DRow(catalogVenueId);
    if (vista) await this.putVista3D(venueId, reidMap(vista.map, `d${venueId.slice(-10)}`), vista.meta);
    // Butacas y zonas nuevas: sus ids son únicos en toda la base y los del catálogo ya están ocupados.
    await this.layouts.saveMap(venueId, organizationId, reidMap(mapData, `v${venueId.slice(-10)}`));
    const seats = mapData.sections.reduce((n, s) => n + (s.seats?.length ? s.seats.length : (s.capacity ?? 0)), 0);
    await this.prisma.venue.update({ where: { id: venueId }, data: { totalCapacity: seats } });
  }

  // ------------------------------------------------------------------ edición en el panel

  private async own(id: string) {
    const orgId = await this.catalogOrgId();
    const v = await this.prisma.venue.findFirst({
      where: { id, organizationId: orgId },
      select: {
        id: true, name: true, address: true, city: true, state: true, totalCapacity: true, externalId: true, updatedAt: true,
        _count: { select: { events: true } },
      },
    });
    if (!v) throw new NotFoundException('Ese recinto ya no está en el catálogo.');
    return { orgId, venue: v };
  }

  private async activeMap(id: string, orgId: string): Promise<SeatMapData> {
    const got = await this.asCatalog(orgId, () => this.layouts.getActiveLayout(id, orgId));
    return got.layout.mapData as SeatMapData;
  }

  private async draftRow(venueId: string) {
    const row = await this.prisma.venueLayout.findFirst({
      where: { venueId, name: DRAFT, isActive: false },
      orderBy: { updatedAt: 'desc' },
    });
    return row && { id: row.id, map: row.mapData as unknown as SeatMapData, meta: row.metadata as unknown as DraftMeta };
  }

  private async putDraft(venueId: string, map: SeatMapData, meta: DraftMeta) {
    const old = await this.prisma.venueLayout.findFirst({ where: { venueId, name: DRAFT, isActive: false }, select: { id: true } });
    const data = { mapData: map as unknown as Prisma.InputJsonValue, metadata: meta as unknown as Prisma.InputJsonValue };
    if (old) await this.prisma.venueLayout.update({ where: { id: old.id }, data });
    else await this.prisma.venueLayout.create({ data: { venueId, name: DRAFT, isActive: false, ...data } });
  }

  /** Recinto con el plano que se ve en pantalla: el que se está editando o, si no hay, el guardado. */
  async detail(id: string) {
    const { orgId, venue } = await this.own(id);
    const draft = await this.draftRow(id);
    const mapData = draft?.map ?? (await this.activeMap(id, orgId));
    return {
      venue: { id: venue.id, name: venue.name, address: venue.address, city: venue.city, state: venue.state, totalCapacity: venue.totalCapacity },
      mapData,
      zones: listZones(mapData),
      capacity: mapCapacity(mapData),
      draft: draft
        ? { source: draft.meta.source, notes: draft.meta.notes, warnings: draft.meta.warnings, canUndo: Boolean(draft.meta.previous) }
        : null,
      vista3D: await this.vista3DRow(id).then((v) => v && { mapData: v.map, hecho: v.meta.hecho, uso: v.meta.uso ?? null }),
    };
  }

  // ------------------------------------------------------------------ vista 3D

  /** La vista 3D vive en un layout apagado del mismo recinto: no toca el plano con el que se vende. */
  private async vista3DRow(venueId: string) {
    const row = await this.prisma.venueLayout.findFirst({ where: { venueId, name: VISTA_3D, isActive: false }, orderBy: { updatedAt: 'desc' } });
    return row && { id: row.id, map: row.mapData as unknown as SeatMapData, meta: row.metadata as unknown as Vista3DMeta };
  }

  private async putVista3D(venueId: string, map: SeatMapData, meta: Vista3DMeta) {
    const old = await this.prisma.venueLayout.findFirst({ where: { venueId, name: VISTA_3D, isActive: false }, select: { id: true } });
    const data = { mapData: map as unknown as Prisma.InputJsonValue, metadata: meta as unknown as Prisma.InputJsonValue };
    if (old) await this.prisma.venueLayout.update({ where: { id: old.id }, data });
    else await this.prisma.venueLayout.create({ data: { venueId, name: VISTA_3D, isActive: false, ...data } });
  }

  /** Arma el recinto en 3D con lo que pide la persona, aunque sea una sola frase. */
  private async vista3D(id: string, venue: { name: string; address: string | null; city: string | null; state: string | null }, map: SeatMapData, message: string) {
    let made: Awaited<ReturnType<typeof hazVista3D>>;
    try {
      made = await hazVista3D(this.llm, venue, map, message, `v3-${id.slice(-8)}`);
    } catch (err) {
      this.logger.warn(`Vista 3D de ${id} falló: ${(err as Error).message}`);
      throw new BadRequestException('No se pudo armar el 3D. Intenta otra vez en un momento.');
    }
    await this.putVista3D(id, made.mapData, made.meta);
    return { reply: respuesta3D(made.meta), done: [], skipped: [], warnings: [], ...(await this.detail(id)) };
  }

  async update(id: string, input: { name?: string; address?: string; city?: string; state?: string; totalCapacity?: number }) {
    const { orgId, venue } = await this.own(id);
    const { totalCapacity, ...data } = input;
    if (totalCapacity && totalCapacity !== venue.totalCapacity) {
      if (await this.draftRow(id)) {
        throw new BadRequestException('Guarda o descarta primero los cambios del plano; después cambia el aforo.');
      }
      const map = await this.activeMap(id, orgId);
      if (map.sections.length) {
        const r = applyZoneOps(map, [{ op: 'total', capacity: totalCapacity }]);
        if (r.skipped.length) throw new BadRequestException(r.skipped[0]);
        await this.writeMap(id, orgId, r.mapData);
      } else await this.prisma.venue.update({ where: { id }, data: { totalCapacity } });
    }
    await this.prisma.venue.update({ where: { id }, data: { ...data, ...this.markEdited(venue.externalId) } });
    return this.detail(id);
  }

  private markEdited(externalId: string | null) {
    return externalId && !externalId.endsWith(EDITED) ? { externalId: externalId + EDITED } : {};
  }

  private async writeMap(id: string, orgId: string, map: SeatMapData) {
    // Ids nuevos en cada guardado: los de antes pueden repetirse al cambiar el tamaño de una zona.
    const fresh = reidMap(map, `c${id.slice(-8)}${Date.now().toString(36)}`);
    await this.asCatalog(orgId, () => this.layouts.saveMap(id, orgId, fresh));
    const venue = await this.prisma.venue.update({
      where: { id },
      data: { totalCapacity: mapCapacity(map) },
      select: { name: true, address: true },
    });
    // El 3D sigue al plano: se vuelve a dibujar con lo que la IA ya había decidido, sin gastar.
    const vista = await this.vista3DRow(id);
    if (vista) {
      const { choice, mapData } = dibuja3D(venue, map, vista.meta.choice, `v3-${id.slice(-8)}`);
      await this.putVista3D(id, mapData, { ...vista.meta, choice });
    }
  }

  /** Cambia el plano con palabras. No guarda: queda como borrador a la vista. */
  async chat(id: string, message: string, history: ChatTurn[]) {
    const { orgId, venue } = await this.own(id);
    if (!this.llm.isConfigured()) throw new BadRequestException('La IA no está disponible en este momento. Intenta más tarde.');
    const draft = await this.draftRow(id);
    const map = draft?.map ?? (await this.activeMap(id, orgId));
    if (!map.sections.length) throw new BadRequestException('Este recinto no tiene plano todavía. Sube una imagen del plano.');
    if (pide3D(message)) return this.vista3D(id, venue, map, message);
    const asked = await askMapChange(this.llm, { name: venue.name, zones: listZones(map), capacity: mapCapacity(map), message, history });
    return this.applyOps(id, map, draft?.meta ?? null, asked.ops, asked.reply);
  }

  private async applyOps(id: string, map: SeatMapData, meta: DraftMeta | null, ops: ZoneOp[], reply: string) {
    const r = applyZoneOps(map, ops);
    if (r.done.length) {
      await this.putDraft(id, r.mapData, {
        source: meta?.source ?? 'chat',
        notes: [...(meta?.notes ?? []), ...r.done].slice(-40),
        warnings: [...new Set([...(meta?.warnings ?? []), ...r.warnings])].slice(-6),
        previous: map,
      });
    }
    return { reply, done: r.done, skipped: r.skipped, warnings: r.warnings, ...(await this.detail(id)) };
  }

  /** Lee el plano nuevo del mismo recinto, con las zonas de hoy como guía. No guarda: queda como borrador. */
  async readNewPlan(id: string, imageDataUrl: string, prompt: string) {
    const { orgId } = await this.own(id);
    if (!this.llm.isConfigured()) throw new BadRequestException('La IA no está disponible en este momento. Intenta más tarde.');
    const current = (await this.draftRow(id))?.map ?? (await this.activeMap(id, orgId));
    let drawn: Awaited<ReturnType<typeof readPlanImage>>;
    try {
      drawn = await readPlanImage(this.llm, imageDataUrl, newPlanNotes(prompt, current), { idPrefix: `n${id.slice(-8)}` });
    } catch (err) {
      this.logger.warn(`Plano nuevo de ${id} no se pudo leer: ${(err as Error).message}`);
      throw new BadRequestException('No se pudo leer el plano. Prueba con una imagen más clara o más grande.');
    }
    await this.putDraft(id, distinctColors(drawn.mapData), {
      source: 'plano',
      notes: ['Plano nuevo leído con IA.'],
      warnings: drawn.warnings,
      previous: current.sections.length ? current : null,
    });
    return { read: drawn.read, ...(await this.detail(id)) };
  }

  async undo(id: string) {
    const { orgId } = await this.own(id);
    const draft = await this.draftRow(id);
    if (!draft?.meta.previous) throw new BadRequestException('No hay un cambio que deshacer.');
    const saved = await this.activeMap(id, orgId);
    // Si el paso anterior es lo guardado, ya no hay borrador.
    if (JSON.stringify(listZones(saved)) === JSON.stringify(listZones(draft.meta.previous))) return this.discard(id);
    await this.putDraft(id, draft.meta.previous, { ...draft.meta, notes: draft.meta.notes.slice(0, -1), previous: null });
    return this.detail(id);
  }

  async discard(id: string) {
    await this.own(id);
    await this.prisma.venueLayout.deleteMany({ where: { venueId: id, name: DRAFT, isActive: false } });
    return this.detail(id);
  }

  /** Reemplaza el plano del catálogo. Los eventos ya creados tienen su copia y no cambian. */
  async saveDraft(id: string) {
    const { orgId, venue } = await this.own(id);
    const draft = await this.draftRow(id);
    if (!draft) throw new BadRequestException('No hay cambios que guardar.');
    await this.writeMap(id, orgId, draft.map);
    await this.prisma.venue.update({ where: { id }, data: this.markEdited(venue.externalId) });
    return this.discard(id);
  }

  async remove(id: string) {
    const { venue } = await this.own(id);
    if (venue._count.events) throw new BadRequestException('Este recinto tiene eventos y no se puede borrar.');
    await this.prisma.venue.delete({ where: { id } });
    return { id, name: venue.name };
  }
}

const ZONE_TONES = ['#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444', '#eab308'];

/** Un dibujo de un solo color deja todas las zonas iguales y no se distinguen: cada una toma el suyo. */
export function distinctColors(map: SeatMapData): SeatMapData {
  const zones = listZones(map);
  if (zones.length < 2 || new Set(zones.map((z) => z.color.toLowerCase())).size > 1) return map;
  return applyZoneOps(
    map,
    zones.map((z, i) => ({ op: 'color' as const, zone: z.name, color: ZONE_TONES[i % ZONE_TONES.length]! })),
  ).mapData;
}

/** Indicaciones para leer un plano nuevo: lo que escribió la persona y las zonas de hoy, solo como guía. */
export function newPlanNotes(prompt: string, current: SeatMapData): string {
  const zones = listZones(current);
  const lines = prompt.trim() ? [prompt.trim(), ''] : [];
  if (zones.length) {
    lines.push(
      'Es el plano actualizado de un recinto que ya existe. Estas son sus zonas de antes, solo como guía para los',
      'nombres y el tamaño: si el plano nuevo trae otras zonas u otros números, manda el plano nuevo; si una zona ya',
      'no aparece, no la incluyas; si una sigue igual y el plano no dice cuántos lugares tiene, usa los de antes.',
      ...zones.slice(0, 60).map((z) => `- ${z.name}: ${z.capacity} (${z.kind === 'standing' ? 'de pie' : 'numerada'})`),
    );
  }
  return lines.join('\n');
}
