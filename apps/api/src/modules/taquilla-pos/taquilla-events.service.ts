import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../common/tenant-context.service';
import { DiscoveryService } from '../discovery/discovery.service';
import { PrismaService } from '../prisma/prisma.service';

/** Org de la plataforma (ExperienceBT): su personal vende en la taquilla general. */
const PLATFORM_ORG_SLUGS = new Set(['experiencebt', 'platform']);

export type TaquillaUser = { role?: string; organizationId?: string | null };

/**
 * Eventos que puede vender una taquilla.
 *
 * La taquilla es una sola (taquilla.experiencebt.com.mx) y la opera ExperienceBT:
 * el personal de la plataforma ve los eventos de todos los clientes; un cajero de
 * un cliente sólo ve los de su organización.
 */
@Injectable()
export class TaquillaEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
    private readonly tenant: TenantContextService,
  ) {}

  async orgScope(user: TaquillaUser): Promise<string[]> {
    if (user.role === 'SUPER_ADMIN' || !user.organizationId) return this.allOrgIds();
    const org = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { slug: true },
    });
    if (org && PLATFORM_ORG_SLUGS.has(org.slug)) return this.allOrgIds();
    return [user.organizationId];
  }

  async list(user: TaquillaUser, q?: string) {
    const orgIds = await this.orgScope(user);
    if (!orgIds.length) return [];
    const listed = await this.discovery.listEvents({ orgId: orgIds, q, limit: 100 });
    // Cajero limitado a ciertos eventos: solo ve (y vende) los suyos.
    const allowed = this.tenant.allowedEventIds();
    const events = allowed ? listed.filter((e) => allowed.includes(e.id)) : listed;
    // La taquilla decide desde la lista si la función se vende por asiento o por zona; antes
    // esperaba a pedir el mapa y la pantalla se rearmaba al llegar (capataz r38).
    const ids = events.map((e) => e.id);
    const maps = ids.length
      ? await this.prisma.eventSeatMap.findMany({ where: { eventId: { in: ids } }, select: { eventId: true } })
      : [];
    const withMap = new Set(maps.map((m) => m.eventId));
    // Zonas siempre de la más barata a la más cara: antes el orden cambiaba solo entre cargas y el
    // inicio decía «Desde $950» con boletos de $450 (capataz r64).
    return events.map((e) => ({
      ...e,
      offers: Array.isArray(e.offers)
        ? [...e.offers].sort((a, b) => Number(a.basePrice) - Number(b.basePrice))
        : e.offers,
      hasSeatMap: withMap.has(e.id),
    }));
  }

  private async allOrgIds(): Promise<string[]> {
    const rows = await this.prisma.organization.findMany({ select: { id: true } });
    return rows.map((r) => r.id);
  }
}
