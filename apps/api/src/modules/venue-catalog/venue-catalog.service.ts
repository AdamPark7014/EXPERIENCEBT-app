import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SeatMapData } from '@boletera/shared';
import { generateFromPlan } from '@boletera/venue-engine';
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

/** Organización que guarda el catálogo compartido de recintos (no vende: solo plantillas). */
export const CATALOG_ORG_SLUG = 'catalogo-recintos';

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
  async importSala(r: Palco4Recinto, s: Palco4Sala): Promise<CatalogImportResult> {
    const orgId = await this.catalogOrgId();
    const got = await this.readSala(r, s);
    const capacity = got.comparison.readCapacity || s.aforo;
    const fields = venueFields(r, s, capacity);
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
      take: Math.max(1, Math.min(50, take)),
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
    // Butacas y zonas nuevas: sus ids son únicos en toda la base y los del catálogo ya están ocupados.
    await this.layouts.saveMap(venueId, organizationId, reidMap(mapData, `v${venueId.slice(-10)}`));
    const seats = mapData.sections.reduce((n, s) => n + (s.seats?.length ? s.seats.length : (s.capacity ?? 0)), 0);
    await this.prisma.venue.update({ where: { id: venueId }, data: { totalCapacity: seats } });
  }
}
