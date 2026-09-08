import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { MobileService } from './mobile.service';
import { MobileTeamService } from './mobile-team.service';
import {
  CreateTeamMemberDto,
  RoleInputDto,
  TeamListQueryDto,
  UpdateTeamMemberScopeDto,
  UpsertAssignmentDto,
} from './mobile.dto';

/**
 * Superficie de la app nativa (Android / iOS).
 *
 * Lo que vive aqui es lo que un cliente movil necesita y ningun navegador
 * pedia: un arranque en una sola llamada y la gestion de usuarios con alcance
 * por evento. Todo lo demas —eventos, escaneo, taquilla— la app lo consume de
 * los modulos que ya existian.
 */
@ApiTags('Mobile')
@ApiBearerAuth()
@Controller('mobile')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
export class MobileController {
  constructor(
    private mobile: MobileService,
    private team: MobileTeamService,
  ) {}

  @Get('bootstrap')
  @ApiOperation({ summary: 'Usuario, permisos efectivos, organizacion y eventos alcanzables' })
  bootstrap(@Request() req: { user: AuthenticatedUser }) {
    return this.mobile.bootstrap(req.user.sub);
  }

  @Get('permissions/catalog')
  @ApiOperation({ summary: 'Catalogo de permisos y roles con etiquetas para el formulario' })
  @Roles('VENUE_MANAGER', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  catalog() {
    return this.team.catalog();
  }

  @Get('roles')
  @ApiOperation({ summary: 'Roles personalizados de la organizacion' })
  @Roles('VENUE_MANAGER', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  listRoles(@Query('organizationId') organizationId?: string) {
    return this.team.listRoles(organizationId);
  }

  @Post('roles')
  @ApiOperation({ summary: 'Crea un rol personalizado con sus permisos' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  createRole(@Body() body: RoleInputDto) {
    return this.team.createRole(body);
  }

  @Put('roles/:roleId')
  @ApiOperation({ summary: 'Edita un rol personalizado' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  updateRole(@Param('roleId') roleId: string, @Body() body: RoleInputDto) {
    return this.team.updateRole(roleId, body);
  }

  @Delete('roles/:roleId')
  @ApiOperation({ summary: 'Borra un rol personalizado sin usuarios' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  deleteRole(@Param('roleId') roleId: string, @Query('organizationId') organizationId?: string) {
    return this.team.deleteRole(roleId, organizationId);
  }

  @Get('team')
  @ApiOperation({ summary: 'Equipo de la organizacion con sus permisos efectivos y eventos' })
  @Roles('VENUE_MANAGER', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  listTeam(@Query() query: TeamListQueryDto) {
    return this.team.list(query);
  }

  @Post('team')
  @ApiOperation({ summary: 'Alta de un miembro con rol, alcance por evento y permisos afinados' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  createMember(@Body() body: CreateTeamMemberDto) {
    return this.team.create(body);
  }

  @Put('team/:userId/scope')
  @ApiOperation({ summary: 'Cambia la limitacion por evento y la politica de permisos' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  updateScope(@Param('userId') userId: string, @Body() body: UpdateTeamMemberScopeDto) {
    return this.team.updateScope(userId, body);
  }

  @Put('team/:userId/events/:eventId')
  @ApiOperation({ summary: 'Asigna (o actualiza) un evento a un miembro con sus permisos' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  upsertAssignment(
    @Param('userId') userId: string,
    @Param('eventId') eventId: string,
    @Body() body: UpsertAssignmentDto,
  ) {
    return this.team.upsertAssignment(userId, eventId, body);
  }

  @Delete('team/:userId/events/:eventId')
  @ApiOperation({ summary: 'Retira un evento de un miembro' })
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('role:write')
  removeAssignment(
    @Param('userId') userId: string,
    @Param('eventId') eventId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.team.removeAssignment(userId, eventId, organizationId);
  }
}
