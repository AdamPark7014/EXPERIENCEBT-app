import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { VenueCatalogService } from './venue-catalog.service';

class CatalogQuery {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;
}

@ApiTags('Admin')
@Controller('admin/platform/venue-catalog')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class VenueCatalogController {
  constructor(private readonly catalog: VenueCatalogService) {}

  @Get()
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Recintos del catálogo (con plano) para elegir al crear un evento' })
  search(@Query() query: CatalogQuery) {
    return this.catalog.search(query.q);
  }
}
