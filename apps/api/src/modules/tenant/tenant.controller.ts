import { Controller, Get, Headers, Param, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { requestPublicHost } from './request-host';
import { TenantAssetsService } from './tenant-assets.service';
import { StorefrontPageService, type PublicStorefrontPage } from './storefront-page.service';
import { TenantService } from './tenant.service';
import type { ResolvedTenant, TenantCurrentResponse } from './tenant.types';

function toResponse(organization: ResolvedTenant): TenantCurrentResponse {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    coverUrl: organization.bannerUrl ?? null,
    theme: organization.tenantTheme,
  };
}

@ApiTags('Tenant')
@Controller('tenant')
export class TenantController {
  constructor(
    private readonly tenant: TenantService,
    private readonly assets: TenantAssetsService,
    private readonly pages: StorefrontPageService,
  ) {}

  @Get('current')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Resolve the storefront tenant (public branding only) from the Host header',
  })
  async current(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
  ): Promise<TenantCurrentResponse> {
    return toResponse(await this.tenant.resolveByHost(requestPublicHost(headers)));
  }

  @Get('storefront-status')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Si la página de boletos de ?slug= está fuera de internet (la tienda lo consulta)' })
  async storefrontStatus(@Query('slug') slug?: string): Promise<{ offline: boolean }> {
    return { offline: await this.tenant.storefrontOffline(slug) };
  }

  @Get('storefront-page')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Ficha pública de la página de venta de ?slug= (o el borrador con ?preview=<token>) y los datos reales del evento',
  })
  async storefrontPage(
    @Query('slug') slug?: string,
    @Query('preview') preview?: string,
  ): Promise<PublicStorefrontPage> {
    return this.pages.publicPage(slug, preview);
  }

  @Get('brand')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Marca pública de un evento por ?slug= o ?org= (login y panel en admin.experiencebt.com.mx)',
  })
  async brand(@Query('slug') slug?: string, @Query('org') org?: string): Promise<TenantCurrentResponse> {
    return toResponse(await this.tenant.brandByKey({ slug, org }));
  }

  @Get('assets/:orgId/:file')
  @Throttle({ default: { limit: 3_000, ttl: 60_000 } })
  @ApiOperation({ summary: 'Arte público del evento (logo / portada del login y la tienda)' })
  async asset(
    @Param('orgId') orgId: string,
    @Param('file') file: string,
    @Res() res: Response,
  ): Promise<void> {
    const { bytes, type } = await this.assets.read(orgId, file);
    res.setHeader('Content-Type', type);
    // El nombre lleva el hash del contenido: cambiar el arte cambia la URL.
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  }
}
