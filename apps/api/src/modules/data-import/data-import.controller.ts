import { BadRequestException, Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DataImportService, MAX_FILE_BYTES } from './data-import.service';
import type { ImportPlan } from './plan';

const IDENTIFIER = /^[A-Za-z0-9_-]{1,64}$/;

class ImportOrgParam {
  @IsString()
  @Matches(IDENTIFIER)
  orgId!: string;
}

class ImportSessionParam extends ImportOrgParam {
  @IsString()
  @Matches(/^[a-f0-9]{24}$/)
  id!: string;
}

class CreateImportDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  eventId!: string;
}

class FileNameQuery {
  @IsString()
  @MaxLength(160)
  name!: string;
}

class UpdatePlanDto {
  @ApiProperty({ type: Object })
  @IsObject()
  plan!: ImportPlan;
}

class CommitImportDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  setEventDates?: boolean;
}

/**
 * Importar datos de un evento con la IA de la plataforma (solo SUPER_ADMIN). Flujo: crear → subir archivos →
 * analizar (la IA propone el plan) → corregir el plan si hace falta → cargar.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/platform/clients/:orgId/imports')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@Roles('SUPER_ADMIN')
@Permissions('tenant:manage')
export class DataImportController {
  constructor(private readonly imports: DataImportService) {}

  @Post()
  @ApiOperation({ summary: 'Empieza una importación de datos para un evento del cliente.' })
  create(@Param() p: ImportOrgParam, @Body() body: CreateImportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.imports.create(p.orgId, body.eventId, user.sub);
  }

  @Get(':id')
  get(@Param() p: ImportSessionParam) {
    return this.imports.get(p.orgId, p.id);
  }

  @Put(':id/files')
  @ApiOperation({ summary: 'Sube un archivo (cuerpo binario, application/octet-stream): Excel, CSV, JSON o respaldo SQL.' })
  async addFile(@Param() p: ImportSessionParam, @Query() q: FileNameQuery, @Req() req: Request) {
    // El JSON del servidor no toca application/octet-stream: el archivo se lee aquí con su propio tope.
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_FILE_BYTES) throw new BadRequestException('El archivo pasa de 60 MB.');
      chunks.push(chunk);
    }
    return this.imports.addFile(p.orgId, p.id, q.name, Buffer.concat(chunks));
  }

  @Post(':id/analyze')
  @ApiOperation({ summary: 'La IA lee las hojas y propone qué es cada una y cómo cargarla.' })
  analyze(@Param() p: ImportSessionParam) {
    return this.imports.analyze(p.orgId, p.id);
  }

  @Put(':id/plan')
  updatePlan(@Param() p: ImportSessionParam, @Body() body: UpdatePlanDto) {
    return this.imports.updatePlan(p.orgId, p.id, body.plan);
  }

  @Post(':id/commit')
  @ApiOperation({ summary: 'Carga los datos en el evento (una sola transacción; solo eventos vacíos).' })
  commit(@Param() p: ImportSessionParam, @Body() body: CommitImportDto) {
    return this.imports.commit(p.orgId, p.id, { setEventDates: body.setEventDates !== false });
  }
}
