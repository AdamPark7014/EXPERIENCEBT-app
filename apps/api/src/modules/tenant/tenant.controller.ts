import { Controller, Get, Headers, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { requestPublicHost } from './request-host';
import { TenantAssetsService } from './tenant-assets.service';
import { TenantService } from './tenant.service';
import type { TenantCurrentResponse } from './tenant.types';

@ApiTags('Tenant')
@Controller('tenant')
export class TenantController {
  constructor(
    private readonly tenant: TenantService,
    private readonly assets: TenantAssetsService,
  ) {}

  @Get('current')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Resolve the storefront tenant (public branding only) from the Host header',
  })
  async current(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
  ): Promise<TenantCurrentResponse> {
    const organization = await this.tenant.resolveByHost(requestPublicHost(headers));
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      coverUrl: organization.bannerUrl ?? null,
      theme: organization.tenantTheme,
    };
  }

  @Get('assets/:orgId/:file')
  @Throttle({ default: { limit: 240, ttl: 60_000 } })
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
