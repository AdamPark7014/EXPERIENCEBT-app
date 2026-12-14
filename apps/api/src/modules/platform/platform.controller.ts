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
  PlatformOrgParamDto,
  PlatformOrgUserParamDto,
  PlatformUserParamDto,
  SetActiveDto,
  UpdateServicePlanDto,
} from './platform.dto';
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
  constructor(private readonly platform: PlatformService) {}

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
}
