import { Body, Controller, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  CreateAccountDto,
  CreateClientAccountDto,
  PlatformOrgOfferParamDto,
  PlatformOrgParamDto,
  PlatformOrgUserParamDto,
  PlatformUserParamDto,
  SetActiveDto,
  SetOfferQuantityDto,
  UpdateServicePlanDto,
} from './platform.dto';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { MailService } from '../notification/mail.service';
import { LaunchService } from './launch.service';
import { PlatformService } from './platform.service';

type AuthedRequest = { user?: AuthenticatedUser };

/** Solo el equipo de ExperienceBT (SUPER_ADMIN) en admin.experiencebt.com.mx. */
@ApiTags('Platform')
@ApiBearerAuth()
@Controller('admin/platform')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Permissions('tenant:manage')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly launch: LaunchService,
    private readonly mail: MailService,
    private readonly gateways: PaymentGatewayService,
  ) {}

  @Get('payment-notices')
  @ApiOperation({ summary: 'Desde cuándo CentumPay no confirma los avisos de pago; null si están bien' })
  paymentNotices() {
    return { failingSince: this.gateways.noticesFailingSince()?.toISOString() ?? null };
  }

  @Get('mail-left')
  @ApiOperation({ summary: 'Correos que quedan en el plan del mes; null si no hay tope o no se pudo saber' })
  async mailLeft() {
    return { left: await this.mail.remaining() };
  }

  @Get('launch')
  @ApiOperation({ summary: 'Avance de lanzamiento de todos los clientes (resumen)' })
  launchOverview() {
    return this.launch.overview();
  }

  @Get('clients/:orgId/launch')
  @ApiOperation({ summary: 'Tablero de lanzamiento: qué está listo, qué hace la plataforma sola y qué falta' })
  launchReport(@Param() params: PlatformOrgParamDto) {
    return this.launch.report(params.orgId);
  }

  @Post('clients/:orgId/launch/go-live')
  @ApiOperation({ summary: 'Pone a la venta: emite boletos, abre las funciones, publica la página y reabre la tienda' })
  goLive(@Param() params: PlatformOrgParamDto, @Req() req: AuthedRequest) {
    return this.launch.goLive(params.orgId, req.user?.sub);
  }

  @Put('clients/:orgId/launch/offers/:offerId')
  @ApiOperation({ summary: 'Cambia el cupo de un tipo de boleto (no baja de lo vendido o apartado)' })
  setOfferQuantity(@Param() params: PlatformOrgOfferParamDto, @Body() body: SetOfferQuantityDto, @Req() req: AuthedRequest) {
    return this.launch.setOfferQuantity(params.orgId, params.offerId, body.quantity, req.user?.sub);
  }

  @Get('service-plans')
  @ApiOperation({ summary: 'Modalidad de servicio de todos los clientes (resumen)' })
  listPlans() {
    return this.platform.listServicePlans();
  }

  @Get('clients/:orgId/plan')
  @ApiOperation({ summary: 'Modalidad de servicio del cliente (por evento o permanente)' })
  getPlan(@Param() params: PlatformOrgParamDto) {
    return this.platform.getServicePlan(params.orgId);
  }

  @Put('clients/:orgId/plan')
  @ApiOperation({ summary: 'Cambia la modalidad, cobros y vigencia; ajusta la vigencia del dominio' })
  updatePlan(@Param() params: PlatformOrgParamDto, @Body() body: UpdateServicePlanDto, @Req() req: AuthedRequest) {
    return this.platform.updateServicePlan(params.orgId, body, req.user?.sub);
  }

  @Get('clients/:orgId/accounts')
  @ApiOperation({ summary: 'Cuentas del cliente (administradores, operación, taquilla, acceso)' })
  listAccounts(@Param() params: PlatformOrgParamDto) {
    return this.platform.listClientAccounts(params.orgId);
  }

  @Post('clients/:orgId/accounts')
  @ApiOperation({ summary: 'Crea una cuenta del cliente con contraseña temporal y liga de 7 días' })
  createAccount(@Param() params: PlatformOrgParamDto, @Body() body: CreateClientAccountDto, @Req() req: AuthedRequest) {
    return this.platform.createClientAccount(params.orgId, body, req.user?.sub);
  }

  @Patch('clients/:orgId/accounts/:userId')
  @ApiOperation({ summary: 'Activa o desactiva una cuenta del cliente (cierra sus sesiones)' })
  setAccountActive(@Param() params: PlatformOrgUserParamDto, @Body() body: SetActiveDto, @Req() req: AuthedRequest) {
    return this.platform.setClientAccountActive(params.orgId, params.userId, body.active, req.user?.sub);
  }

  @Post('clients/:orgId/accounts/:userId/password')
  @ApiOperation({ summary: 'Contraseña temporal y liga nuevas para una cuenta del cliente (cierra sus sesiones)' })
  resetAccountPassword(@Param() params: PlatformOrgUserParamDto, @Req() req: AuthedRequest) {
    return this.platform.resetClientAccountPassword(params.orgId, params.userId, req.user?.sub);
  }

  @Get('team')
  @ApiOperation({ summary: 'Equipo interno de ExperienceBT' })
  listTeam() {
    return this.platform.listInternalTeam();
  }

  @Post('team')
  @ApiOperation({ summary: 'Da de alta a alguien del equipo de ExperienceBT' })
  createMember(@Body() body: CreateAccountDto, @Req() req: AuthedRequest) {
    return this.platform.createInternalMember(body, req.user?.sub);
  }

  @Patch('team/:userId')
  @ApiOperation({ summary: 'Activa o desactiva a alguien del equipo interno' })
  setMemberActive(@Param() params: PlatformUserParamDto, @Body() body: SetActiveDto, @Req() req: AuthedRequest) {
    return this.platform.setInternalMemberActive(params.userId, body.active, req.user?.sub);
  }

  @Post('team/:userId/password')
  @ApiOperation({ summary: 'Contraseña nueva para alguien del equipo interno; apaga sus dos pasos y cierra sus sesiones' })
  resetMemberPassword(@Param() params: PlatformUserParamDto, @Req() req: AuthedRequest) {
    return this.platform.resetInternalMemberPassword(params.userId, req.user?.sub);
  }
}
