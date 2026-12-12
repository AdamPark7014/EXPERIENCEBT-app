import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString, Matches, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TENANT_ASSET_KINDS, TenantAssetsService, type TenantAssetKind } from './tenant-assets.service';

export class UploadTenantAssetDto {
  @IsIn(TENANT_ASSET_KINDS)
  kind!: TenantAssetKind;

  /** data:image/(png|jpeg|webp);base64,… reducida en el navegador. */
  @IsString()
  @MaxLength(1_000_000)
  @Matches(/^data:image\/(png|jpeg|jpg|webp);base64,/)
  dataUrl!: string;
}

class OrgParam {
  @Matches(/^[A-Za-z0-9_-]{6,64}$/)
  orgId!: string;
}

@ApiTags('Admin')
@Controller('admin/platform/clients')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@ApiBearerAuth()
export class TenantAssetsController {
  constructor(private readonly assets: TenantAssetsService) {}

  @Post(':orgId/assets')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Sube el logo o el arte (portada) del evento de un cliente' })
  upload(@Param() params: OrgParam, @Body() body: UploadTenantAssetDto) {
    return this.assets.save(params.orgId, body.kind, body.dataUrl);
  }
}
