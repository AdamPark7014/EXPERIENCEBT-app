import { Throttle } from '@nestjs/throttler';
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EventScopeGuard } from '../auth/event-scope.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  ExpressApplyDto,
  ExpressTextDto,
  SetActiveDto,
  TeamEventParamDto,
  TeamMemberParamDto,
  VaultOpenDto,
  VaultPassDto,
} from './team-express.dto';
import { TeamExpressService } from './team-express.service';

type AuthedRequest = { user?: AuthenticatedUser };

function who(req: AuthedRequest): AuthenticatedUser {
  if (!req.user) throw new UnauthorizedException();
  return req.user;
}

/**
 * Equipo y accesos de un evento. Sin `@Roles`: el servicio decide por nivel (ExperienceBT y dirección del cliente
 * administran; supervisión solo ve la lista). Las acciones de bóveda van por POST para que el pase no viaje en la URL.
 */
@ApiTags('Team express')
@ApiBearerAuth()
@Controller('events/:eventId/team')
@UseGuards(JwtAuthGuard, EventScopeGuard)
export class TeamExpressController {
  constructor(private readonly team: TeamExpressService) {}

  @Get()
  @ApiOperation({ summary: 'Estaciones y personas del evento, con su estado' })
  list(@Param() p: TeamEventParamDto, @Req() req: AuthedRequest) {
    return this.team.team(p.eventId, who(req));
  }

  @Post('plan')
  // Arma el equipo con IA de pago: tope para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @ApiOperation({ summary: 'Interpreta el texto del alta exprés; no crea nada' })
  plan(@Param() p: TeamEventParamDto, @Body() body: ExpressTextDto, @Req() req: AuthedRequest) {
    return this.team.plan(p.eventId, who(req), body.text);
  }

  @Post('apply')
  @ApiOperation({ summary: 'Crea las estaciones y personas revisadas; devuelve las contraseñas una sola vez' })
  apply(@Param() p: TeamEventParamDto, @Body() body: ExpressApplyDto, @Req() req: AuthedRequest) {
    return this.team.apply(p.eventId, who(req), body);
  }

  @Patch('members/:userId')
  @ApiOperation({ summary: 'Habilita o apaga un acceso' })
  setActive(@Param() p: TeamMemberParamDto, @Body() body: SetActiveDto, @Req() req: AuthedRequest) {
    return this.team.setActive(p.eventId, who(req), p.userId, body.active);
  }

  @Post('field')
  @HttpCode(200)
  @ApiOperation({ summary: 'Habilita o apaga todas las estaciones del evento' })
  setField(@Param() p: TeamEventParamDto, @Body() body: SetActiveDto, @Req() req: AuthedRequest) {
    return this.team.setFieldActive(p.eventId, who(req), body.active);
  }

  @Post('vault/open')
  @HttpCode(200)
  @ApiOperation({ summary: 'Abre la bóveda 10 minutos con la contraseña de quien entra' })
  open(@Param() p: TeamEventParamDto, @Body() body: VaultOpenDto, @Req() req: AuthedRequest) {
    return this.team.openVault(p.eventId, who(req), body.password);
  }

  @Post('vault/:userId/reveal')
  @HttpCode(200)
  @ApiOperation({ summary: 'Muestra la contraseña de una estación (queda en el registro)' })
  reveal(@Param() p: TeamMemberParamDto, @Body() body: VaultPassDto, @Req() req: AuthedRequest) {
    return this.team.reveal(p.eventId, who(req), p.userId, body.pass);
  }

  @Post('vault/:userId/rotate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Pone contraseña nueva a una estación y cierra sus sesiones' })
  rotate(@Param() p: TeamMemberParamDto, @Body() body: VaultPassDto, @Req() req: AuthedRequest) {
    return this.team.rotate(p.eventId, who(req), p.userId, body.pass);
  }

  @Get('log')
  @ApiOperation({ summary: 'Registro de bóveda y accesos del evento' })
  log(@Param() p: TeamEventParamDto, @Req() req: AuthedRequest) {
    return this.team.log(p.eventId, who(req));
  }
}
