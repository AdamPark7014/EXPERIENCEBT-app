import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformOrgParamDto } from '../platform/platform.dto';
import { AssistantService } from './assistant.service';

export class AssistantBudgetDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  monthlyUsd!: number;
}

/** Panel de plataforma: gasto del asistente del cliente, su tope y las preguntas que su ficha no respondió. */
@ApiTags('Asistente')
@ApiBearerAuth()
@Controller('admin/platform/clients/:orgId/assistant')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class AssistantAdminController {
  constructor(private readonly assistant: AssistantService) {}

  @Get()
  @ApiOperation({ summary: 'Gasto del mes, tope y preguntas sin respuesta del asistente del cliente' })
  overview(@Param() params: PlatformOrgParamDto) {
    return this.assistant.overview(params.orgId);
  }

  @Put('budget')
  @ApiOperation({ summary: 'Tope mensual del asistente para este cliente (0 lo apaga)' })
  setBudget(@Param() params: PlatformOrgParamDto, @Body() body: AssistantBudgetDto) {
    return this.assistant.setBudget(params.orgId, body.monthlyUsd);
  }
}
