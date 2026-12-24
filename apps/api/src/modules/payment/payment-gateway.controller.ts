import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TenantContextService } from '../../common/tenant-context.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PaymentGatewayService } from './payment-gateway.service';

class GatewayScopeQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string;
}

class SaveGatewayDto extends GatewayScopeQueryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  provider!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  /** Llaves del proveedor. Campo vacío = conservar la que ya está guardada. */
  @IsOptional()
  @IsObject()
  credentials?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(22)
  statementDescriptor?: string;

  @IsOptional()
  @IsBoolean()
  testMode?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

/**
 * Pasarela de pagos desde el panel: por organización, por evento y la
 * predeterminada de la plataforma. Las llaves entran aquí y no vuelven a salir.
 */
@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('payments/gateway')
export class PaymentGatewayController {
  constructor(
    private readonly gateways: PaymentGatewayService,
    private readonly tenant: TenantContextService,
  ) {}

  private actor(user?: AuthenticatedUser): string {
    return user?.email || user?.sub || 'admin';
  }

  private assertPlatformOperator(): void {
    if (!this.tenant.current().privileged) {
      throw new ForbiddenException('Solo la plataforma configura la pasarela predeterminada');
    }
  }

  /**
   * Un operador de la plataforma que abre un evento no manda la organización:
   * se toma del evento. Los demás quedan fijos a la suya.
   */
  private async organizationFor(scope: GatewayScopeQueryDto): Promise<string> {
    let requested = scope.organizationId || undefined;
    if (!requested && scope.eventId && this.tenant.current().privileged) {
      requested = (await this.gateways.organizationOfEvent(scope.eventId)) ?? undefined;
    }
    return this.tenant.resolveOrganization(requested);
  }

  @Get()
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:read')
  @ApiOperation({ summary: 'Pasarela de la organización y del evento, y con cuál se cobraría hoy' })
  async view(@Query() query: GatewayScopeQueryDto) {
    const organizationId = await this.organizationFor(query);
    return this.gateways.view(organizationId, query.eventId || undefined);
  }

  @Put()
  // A qué cuenta entra el dinero lo decide ExperienceBT (una sola cuenta para todo), no el cliente.
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Guarda la pasarela de la organización o de un evento (llaves cifradas)' })
  async save(@Body() dto: SaveGatewayDto, @CurrentUser() user: AuthenticatedUser) {
    const organizationId = await this.organizationFor(dto);
    return this.gateways.save(
      { organizationId, eventId: dto.eventId || null },
      dto,
      this.actor(user),
    );
  }

  @Delete()
  // A qué cuenta entra el dinero lo decide ExperienceBT (una sola cuenta para todo), no el cliente.
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Quita la pasarela de la organización o del evento' })
  async remove(@Query() query: GatewayScopeQueryDto, @CurrentUser() user: AuthenticatedUser) {
    const organizationId = await this.organizationFor(query);
    return this.gateways.remove(
      { organizationId, eventId: query.eventId || null },
      this.actor(user),
    );
  }

  @Get('platform')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Pasarela predeterminada de la plataforma' })
  platformView() {
    this.assertPlatformOperator();
    return this.gateways.platformView();
  }

  @Put('platform')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Guarda la pasarela predeterminada de la plataforma' })
  savePlatform(@Body() dto: SaveGatewayDto, @CurrentUser() user: AuthenticatedUser) {
    this.assertPlatformOperator();
    return this.gateways.save({ organizationId: null, eventId: null }, dto, this.actor(user));
  }

  @Delete('platform')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Quita la pasarela predeterminada de la plataforma' })
  removePlatform(@CurrentUser() user: AuthenticatedUser) {
    this.assertPlatformOperator();
    return this.gateways.remove({ organizationId: null, eventId: null }, this.actor(user));
  }
}
