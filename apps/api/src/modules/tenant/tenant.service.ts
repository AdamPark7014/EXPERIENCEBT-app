import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  experienceHostRootsFromEnv,
  normalizeHost,
  parseExperienceHost,
} from '@boletera/shared';
import { PrismaService } from '../prisma/prisma.service';
import { TenantScopeService } from './tenant-scope.service';
import type { ResolvedTenant } from './tenant.types';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '::']);
const HOSTNAME_PATTERN = /^[a-z0-9._:-]{1,253}$/;
/** Must match seed-v2 platform org (`packages/database/scripts/seed.ts`). */
const DEFAULT_DEMO_SLUG = 'boletera-plataforma';

/** Orgs included in the local marketplace cartellera (loopback Host). */
const LOCAL_MARKETPLACE_SLUGS = [
  'boletera-plataforma',
  'ocesa-live',
  'cie-espectaculos',
  'teatro-nacional-mx',
] as const;

/** Public storefront projection: never expose banking, fiscal or settings data. */
const TENANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  bannerUrl: true,
  tenantTheme: {
    select: {
      id: true,
      organizationId: true,
      primaryColor: true,
      secondaryColor: true,
      accentColor: true,
      logoUrl: true,
      faviconUrl: true,
      wordmarkLogoUrl: true,
      displayName: true,
      wordmark: true,
      supportEmail: true,
      panelTitle: true,
      boxofficeTitle: true,
      adminSubtitle: true,
      boxofficeSubtitle: true,
      description: true,
      emailPlaceholder: true,
      footerTemplate: true,
      dataBrand: true,
      themeColor: true,
      printHeader: true,
      printTagline: true,
      heroMode: true,
      eventTemplate: true,
      featureFlags: true,
      subdomain: true,
      customDomain: true,
    },
  },
} satisfies Prisma.OrganizationSelect;

@Injectable()
export class TenantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TenantScopeService,
  ) {}

  async resolveByHost(host: string): Promise<ResolvedTenant> {
    const hostname = normalizeHost(host);
    if (!hostname || !HOSTNAME_PATTERN.test(hostname)) {
      throw new BadRequestException('Invalid host');
    }

    const tenant = await this.lookup(hostname);
    if (!tenant) throw new NotFoundException('Tenant not found');

    this.scope.assertAnonymousOrOwn(tenant.id);
    return tenant;
  }

  /**
   * Marca pública de un evento por slug o por id de organización. La usa el panel
   * central (admin.experiencebt.com.mx): todos los promotores entran por el mismo
   * host, así que la marca no sale del Host sino de `?evento=` o de su sesión.
   * Misma proyección pública que `/tenant/current` (sin datos bancarios ni fiscales).
   */
  /** ¿La página de boletos de este slug está fuera de internet? Slug desconocido: no. */
  async storefrontOffline(slugRaw: string | undefined): Promise<boolean> {
    const slug = slugRaw?.trim().toLowerCase();
    if (!slug || !/^[a-z0-9-]{1,63}$/.test(slug)) return false;
    const byTheme = await this.prisma.tenantTheme.findFirst({
      where: { subdomain: slug },
      select: { organization: { select: { settings: true } } },
    });
    const org =
      byTheme?.organization ??
      (await this.prisma.organization.findUnique({ where: { slug }, select: { settings: true } }));
    const sf = org?.settings && typeof org.settings === 'object' && !Array.isArray(org.settings)
      ? (org.settings as Record<string, unknown>).storefront
      : null;
    return Boolean(sf && typeof sf === 'object' && (sf as { offline?: unknown }).offline === true);
  }

  async brandByKey(key: { slug?: string; org?: string }): Promise<ResolvedTenant> {
    const slug = key.slug?.trim().toLowerCase();
    const org = key.org?.trim();
    if (slug && /^[a-z0-9-]{1,63}$/.test(slug)) {
      const byTheme = await this.prisma.tenantTheme.findFirst({
        where: { subdomain: slug },
        select: { organization: { select: TENANT_SELECT } },
      });
      if (byTheme) return byTheme.organization;
      const bySlug = await this.prisma.organization.findUnique({ where: { slug }, select: TENANT_SELECT });
      if (bySlug) return bySlug;
    } else if (org && /^[A-Za-z0-9_-]{6,64}$/.test(org)) {
      const byId = await this.prisma.organization.findUnique({ where: { id: org }, select: TENANT_SELECT });
      if (byId) return byId;
    } else {
      throw new BadRequestException('Indica el evento (slug u org).');
    }
    throw new NotFoundException('Evento no encontrado');
  }

  /**
   * Organization IDs visible on the public storefront for this Host.
   * Loopback aggregates the seed marketplace so local cartelera is not empty.
   */
  async discoveryOrgIds(host: string): Promise<string[]> {
    const primary = await this.resolveByHost(host);
    const hostname = normalizeHost(host);
    if (!LOOPBACK_HOSTS.has(hostname)) return [primary.id];

    // Modo tenant fijo (evento único): con DEMO_TENANT_SLUG explícito, el
    // marketplace local se limita a ese tenant en vez de mezclar las orgs de
    // demo. Sin la variable, el comportamiento demo queda intacto.
    if (process.env.DEMO_TENANT_SLUG?.trim()) return [primary.id];

    const rows = await this.prisma.organization.findMany({
      where: { slug: { in: [...LOCAL_MARKETPLACE_SLUGS] } },
      select: { id: true },
    });
    const ids = rows.map((row) => row.id);
    return ids.length > 0 ? ids : [primary.id];
  }

  private async lookup(hostname: string): Promise<ResolvedTenant | null> {
    if (LOOPBACK_HOSTS.has(hostname)) return this.demoTenant();

    const parsed = parseExperienceHost(hostname, experienceHostRootsFromEnv());
    if (parsed.surface === 'unknown') {
      // Dominio propio del evento (venta de boletos): feriadepuebla.mx o www.feriadepuebla.mx.
      const apex = hostname.replace(/:\d+$/, '').replace(/^www\./, '');
      const byCustom = await this.prisma.tenantTheme.findFirst({
        where: { customDomain: apex },
        select: { organization: { select: TENANT_SELECT } },
      });
      return byCustom?.organization ?? null;
    }
    if (parsed.surface === 'corporate' || parsed.surface === 'platform_admin') {
      return null;
    }

    const tenantSlug = parsed.tenantSlug;
    if (!tenantSlug) return null;

    const byTheme = await this.prisma.tenantTheme.findFirst({
      where: { OR: [{ subdomain: tenantSlug }, { customDomain: hostname }] },
      select: { organization: { select: TENANT_SELECT } },
    });
    if (byTheme) return byTheme.organization;

    return this.prisma.organization.findUnique({
      where: { slug: tenantSlug },
      select: TENANT_SELECT,
    });
  }

  /**
   * Local development entry point. There is deliberately no "first organization
   * in the table" fallback: on an unmatched host that would hand an arbitrary
   * tenant's identity to the caller.
   */
  private demoTenant(): Promise<ResolvedTenant | null> {
    const slug = process.env.DEMO_TENANT_SLUG?.trim() || DEFAULT_DEMO_SLUG;
    return this.prisma.organization.findUnique({
      where: { slug },
      select: TENANT_SELECT,
    });
  }
}
