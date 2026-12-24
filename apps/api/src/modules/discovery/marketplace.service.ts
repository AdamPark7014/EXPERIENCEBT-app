import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { DiscoveryEventsQueryDto } from './discovery.dto';
import { DiscoveryService } from './discovery.service';
import { inExperienceApp } from './marketplace-listing';

/** El cliente dueño de cada evento. La app hace el detalle, la compra y el pago en `host`. */
export type MarketplaceTenant = {
  host: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  brand: { primary: string; secondary: string; accent: string | null };
};

@Injectable()
export class MarketplaceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
  ) {}

  async listEvents(query: DiscoveryEventsQueryDto) {
    const tenants = await this.listedTenants();
    if (!tenants.size) return [];
    const rows = await this.discovery.listEvents({
      orgId: [...tenants.values()].map((t) => t.organizationId),
      q: query.q,
      city: query.city && query.city !== 'ALL' ? query.city : undefined,
      category: query.category && query.category !== 'ALL' ? query.category : undefined,
      venueSlug: query.venueSlug,
      when: query.when,
      from: query.from,
      to: query.to,
      limit: query.limit,
      cursor: query.cursor,
      upcomingOnly: true,
    });
    return rows.flatMap((row) => {
      const found = tenants.get(row.organization.slug);
      return found ? [{ ...row, tenant: found.tenant }] : [];
    });
  }

  /** Clientes encendidos, por slug de la organización (lo que trae cada fila pública). */
  private async listedTenants(): Promise<Map<string, { organizationId: string; tenant: MarketplaceTenant }>> {
    const root = (process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
    const orgs = await this.prisma.organization.findMany({
      where: {
        tenantTheme: { isNot: null },
        settings: { path: ['marketplace', 'listed'], equals: true },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        settings: true,
        tenantTheme: {
          select: {
            subdomain: true,
            displayName: true,
            logoUrl: true,
            primaryColor: true,
            secondaryColor: true,
            accentColor: true,
          },
        },
      },
    });
    const out = new Map<string, { organizationId: string; tenant: MarketplaceTenant }>();
    for (const org of orgs) {
      const theme = org.tenantTheme;
      if (!theme || !inExperienceApp(org.settings)) continue;
      const slug = theme.subdomain || org.slug;
      out.set(org.slug, {
        organizationId: org.id,
        tenant: {
          host: `${slug}.${root}`,
          slug,
          name: theme.displayName || org.name,
          logoUrl: theme.logoUrl ?? org.logoUrl,
          brand: { primary: theme.primaryColor, secondary: theme.secondaryColor, accent: theme.accentColor },
        },
      });
    }
    return out;
  }
}
