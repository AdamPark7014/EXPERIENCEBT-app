import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Request, Response } from 'express';
import { filenameStampMx } from '../common/mx-datetime.util';
import { ScanApiKeyGuard } from '../scan/scan-api-key.guard';
import { ElisaDto } from './dto/elisa.dto';
import { EmpresaDto } from './dto/empresa.dto';
import { EstudianteDto } from './dto/estudiante.dto';
import { buildReporteXlsx } from './reporte-excel';
import { RegistrationsService } from './registrations.service';

async function assertValidDto<T extends object>(
  cls: new () => T,
  data: object,
): Promise<T> {
  const dto = plainToInstance(cls, data);
  const errors = await validate(dto, {
    whitelist: true,
    forbidUnknownValues: false,
  });
  if (errors.length) {
    const message = errors
      .flatMap((e) => Object.values(e.constraints ?? {}))
      .join(', ');
    throw new BadRequestException(message || 'Datos de registro inválidos.');
  }
  return dto;
}

/** Aligned with `@registro/shared` options — kept local so API boots without shared dist. */
const POSICION_EMPRESA = [
  'Propietario / director / socio',
  'Gerente',
  'Ejecutivo / Asistente',
  'Consultor',
  'Otro',
] as const;

const AREA_RESPONSABILIDAD = [
  'Compras',
  'Diseño',
  'Empaque y etiqueta',
  'Operaciones',
  'Producción - Instalación',
  'Otro',
  'Desarrollo de negocios',
  'Diseño de interiores - Arquitecto',
  'Marketing',
  'Planeación',
  'Ventas',
] as const;

const PRODUCTOS_INTERES = [
  'Impresión digital',
  'Maquinaria de serigrafía',
  'Impresión 3D',
  'Decoración de interiores',
  'Wrapping',
  'Medios y sustratos',
  'Tintas y consumibles',
  'Otro',
  'Impresión textil y decoración de prendas',
  'Impresión Empaque y etiqueta',
  'Fabricación textil',
  'Señalización y display',
  'Corte, grabado y acabado',
  'Artículos promocionales',
  'Tampografía',
] as const;

/** Stricter than global 100/min — registration POSTs are abuse-prone. */
const REGISTRATION_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

const EMPRESA_EXAMPLE: EmpresaDto = {
  email: 'ana.lopez@empresa.mx',
  emailConfirm: 'ana.lopez@empresa.mx',
  nombre: 'Ana',
  apellidoPaterno: 'López',
  empresa: 'Impresos del Norte',
  telefono: '5512345678',
  ciudad: 'Monterrey',
  estado: 'Nuevo León',
  posicionEmpresa: 'Gerente',
  areaResponsabilidad: 'Compras',
  productosInteres: ['Impresión digital', 'Sustratos'],
};

const ESTUDIANTE_EXAMPLE: EstudianteDto = {
  email: 'juan.perez@alumno.edu.mx',
  nombre: 'Juan',
  apellidoPaterno: 'Pérez',
  telefono: '5587654321',
  institucionEducativa: 'Universidad Nacional',
  grado: '5º semestre',
};

const ELISA_EXAMPLE: ElisaDto = {
  nombre: 'María García',
  telefono: '5599887766',
  codigoPostal: '64000',
  correo: 'maria.garcia@correo.mx',
  boletos: 1,
};

function pick(body: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (body[key] !== undefined && body[key] !== null && body[key] !== '') {
      return body[key];
    }
  }
  return undefined;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : value != null ? String(value) : '';
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === 'string' && value.trim()) return [value];
  return [];
}

function mapEmpresaBody(body: Record<string, unknown>): EmpresaDto {
  const dto = new EmpresaDto();
  dto.email = asString(pick(body, 'email'));
  dto.emailConfirm = asString(
    pick(body, 'emailConfirm', 'email_confirm', 'confirmar_email', 'email'),
  );
  dto.nombre = asString(pick(body, 'nombre'));
  dto.apellidoPaterno = asString(
    pick(body, 'apellidoPaterno', 'apellido_paterno'),
  );
  const cargo = pick(body, 'cargo');
  if (cargo != null) dto.cargo = asString(cargo);
  dto.empresa = asString(pick(body, 'empresa'));
  dto.telefono = asString(pick(body, 'telefono'));
  dto.ciudad = asString(pick(body, 'ciudad'));
  dto.estado = asString(pick(body, 'estado'));
  dto.posicionEmpresa = asString(
    pick(body, 'posicionEmpresa', 'posicion_empresa'),
  );
  const posicionOtro = pick(body, 'posicionOtro', 'posicion_otro');
  if (posicionOtro != null) dto.posicionOtro = asString(posicionOtro);
  dto.areaResponsabilidad = asString(
    pick(body, 'areaResponsabilidad', 'area_responsabilidad'),
  );
  dto.productosInteres = asStringArray(
    pick(body, 'productosInteres', 'productos_interes'),
  );
  return dto;
}

function mapEstudianteBody(body: Record<string, unknown>): EstudianteDto {
  const dto = new EstudianteDto();
  dto.email = asString(pick(body, 'email', 'correo'));
  dto.nombre = asString(pick(body, 'nombre'));
  dto.apellidoPaterno = asString(
    pick(body, 'apellidoPaterno', 'apellido_paterno'),
  );
  dto.telefono = asString(pick(body, 'telefono'));
  dto.institucionEducativa = asString(
    pick(
      body,
      'institucionEducativa',
      'institucion_educativa',
      'institucion',
    ),
  );
  dto.grado = asString(pick(body, 'grado'));
  return dto;
}

function mapElisaBody(body: Record<string, unknown>): ElisaDto {
  const dto = new ElisaDto();
  dto.nombre = asString(pick(body, 'nombre'));
  dto.telefono = asString(pick(body, 'telefono'));
  dto.codigoPostal = asString(
    pick(body, 'codigoPostal', 'codigo_postal', 'cp'),
  );
  dto.correo = asString(pick(body, 'correo', 'email'));
  const boletosRaw = pick(body, 'boletos', 'cantidad_boletos');
  if (boletosRaw !== undefined) {
    const n =
      typeof boletosRaw === 'number'
        ? boletosRaw
        : Number.parseInt(String(boletosRaw), 10);
    dto.boletos = n === 2 ? 2 : 1;
  } else {
    dto.boletos = 1;
  }
  return dto;
}

@ApiTags('registrations')
@Controller()
export class RegistrationsController {
  constructor(private readonly registrations: RegistrationsService) {}

  // ——— Modern API ———

  @Get('api/registrations/options')
  @ApiOperation({
    summary: 'List registration form options',
    description:
      'Returns POSICION_EMPRESA, AREA_RESPONSABILIDAD, and PRODUCTOS_INTERES option lists.',
  })
  getOptions() {
    return {
      POSICION_EMPRESA: [...POSICION_EMPRESA],
      AREA_RESPONSABILIDAD: [...AREA_RESPONSABILIDAD],
      PRODUCTOS_INTERES: [...PRODUCTOS_INTERES],
    };
  }

  @Get('api/registrations/status')
  @ApiOperation({
    summary: 'Registration open/closed status',
    description:
      'Returns whether NEW registration inserts are allowed. Confirm/boleto/scan stay available when closed.',
  })
  getStatus() {
    return this.registrations.isOpen();
  }

  @Get('api/registrations/estadistico')
  @UseGuards(ScanApiKeyGuard)
  @ApiOperation({
    summary: 'Registration statistics (estadístico)',
    description:
      'Totals, per-day counts, and every registration with fecha y hora de registro (America/Mexico_City). Requires header x-scan-key when SCAN_API_KEY is set.',
  })
  getEstadistico() {
    return this.registrations.getEstadistico();
  }

  @Get('api/registrations/reporte.xlsx')
  @UseGuards(ScanApiKeyGuard)
  @ApiOperation({
    summary: 'Download the Excel report',
    description:
      'Excel workbook (Resumen + Registros) including Fecha y Hora de registro per row (America/Mexico_City). Requires header x-scan-key when SCAN_API_KEY is set.',
  })
  async downloadReporte(@Res() res: Response) {
    const estadistico = await this.registrations.getEstadistico();
    const buffer = await buildReporteXlsx(estadistico);
    const stamp = filenameStampMx(new Date(estadistico.generatedAt));
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="reporte-registros-${stamp}.xlsx"`,
    );
    res.send(buffer);
  }

  @Post('api/registrations/empresa')
  @HttpCode(201)
  @Throttle(REGISTRATION_THROTTLE)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ApiOperation({
    summary: 'Register empresa attendee',
    description: 'Creates an empresa registration and queues the confirmation email.',
  })
  @ApiBody({
    type: EmpresaDto,
    examples: {
      default: {
        summary: 'Typical empresa registration',
        value: EMPRESA_EXAMPLE,
      },
      posicionOtro: {
        summary: 'With custom position (Otro)',
        value: {
          ...EMPRESA_EXAMPLE,
          posicionEmpresa: 'Otro',
          posicionOtro: 'Director de innovación',
        },
      },
    },
  })
  createEmpresa(@Body() dto: EmpresaDto) {
    return this.registrations.createEmpresa(dto);
  }

  @Post('api/registrations/estudiante')
  @HttpCode(201)
  @Throttle(REGISTRATION_THROTTLE)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ApiOperation({
    summary: 'Register estudiante attendee',
    description: 'Creates a student registration and queues the confirmation email.',
  })
  @ApiBody({
    type: EstudianteDto,
    examples: {
      default: {
        summary: 'Typical student registration',
        value: ESTUDIANTE_EXAMPLE,
      },
    },
  })
  createEstudiante(@Body() dto: EstudianteDto) {
    return this.registrations.createEstudiante(dto);
  }

  @Post('api/registrations/elisa')
  @HttpCode(201)
  @Throttle(REGISTRATION_THROTTLE)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ApiOperation({
    summary: 'Register Evento ELISA attendee',
    description: 'Creates an ELISA event registration and queues the confirmation email.',
  })
  @ApiBody({
    type: ElisaDto,
    examples: {
      default: {
        summary: 'Typical ELISA registration',
        value: ELISA_EXAMPLE,
      },
    },
  })
  createElisa(@Body() dto: ElisaDto) {
    return this.registrations.createElisa(dto);
  }

  @Get('api/registrations/confirm/:token')
  @ApiOperation({
    summary: 'Confirm registration by token',
    description: 'Marks the registration as confirmed using the email confirmation token.',
  })
  confirm(@Param('token') token: string) {
    return this.registrations.confirmByToken(token);
  }

  @Get('api/registrations/:uuid/badge')
  @ApiOperation({
    summary: 'Get badge data by UUID',
    description: 'Returns badge / QR payload for a confirmed registration.',
  })
  getBadge(@Param('uuid') uuid: string) {
    return this.registrations.getBadgeByUuid(uuid);
  }

  @Get('api/registrations/:uuid')
  @ApiOperation({
    summary: 'Get registration by UUID',
    description: 'Returns registration details for the given UUID.',
  })
  getByUuid(@Param('uuid') uuid: string) {
    return this.registrations.getByUuid(uuid);
  }

  // ——— Legacy aliases (form-urlencoded + JSON) ———

  @Post('registro_empresario')
  @HttpCode(200)
  @Throttle(REGISTRATION_THROTTLE)
  @ApiOperation({
    summary: 'Legacy: register empresario',
    description:
      'Legacy alias for empresa registration. Accepts JSON or form-urlencoded; snake_case field aliases are supported.',
  })
  @ApiBody({
    type: EmpresaDto,
    examples: {
      json: {
        summary: 'JSON (camelCase)',
        value: EMPRESA_EXAMPLE,
      },
      snakeCase: {
        summary: 'JSON / form with snake_case aliases',
        value: {
          email: EMPRESA_EXAMPLE.email,
          email_confirm: EMPRESA_EXAMPLE.emailConfirm,
          nombre: EMPRESA_EXAMPLE.nombre,
          apellido_paterno: EMPRESA_EXAMPLE.apellidoPaterno,
          empresa: EMPRESA_EXAMPLE.empresa,
          telefono: EMPRESA_EXAMPLE.telefono,
          ciudad: EMPRESA_EXAMPLE.ciudad,
          estado: EMPRESA_EXAMPLE.estado,
          posicion_empresa: EMPRESA_EXAMPLE.posicionEmpresa,
          area_responsabilidad: EMPRESA_EXAMPLE.areaResponsabilidad,
          productos_interes: EMPRESA_EXAMPLE.productosInteres,
        },
      },
    },
  })
  async legacyEmpresa(@Req() req: Request) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const dto = await assertValidDto(EmpresaDto, mapEmpresaBody(body));
    return this.registrations.createEmpresa(dto);
  }

  @Post('registro_alumno')
  @HttpCode(200)
  @Throttle(REGISTRATION_THROTTLE)
  @ApiOperation({
    summary: 'Legacy: register alumno',
    description:
      'Legacy alias for estudiante registration. Accepts JSON or form-urlencoded; `correo` and `apellido_paterno` aliases are supported.',
  })
  @ApiBody({
    type: EstudianteDto,
    examples: {
      json: {
        summary: 'JSON (camelCase)',
        value: ESTUDIANTE_EXAMPLE,
      },
      aliases: {
        summary: 'With legacy field aliases',
        value: {
          correo: ESTUDIANTE_EXAMPLE.email,
          nombre: ESTUDIANTE_EXAMPLE.nombre,
          apellido_paterno: ESTUDIANTE_EXAMPLE.apellidoPaterno,
          telefono: ESTUDIANTE_EXAMPLE.telefono,
          institucion_educativa: ESTUDIANTE_EXAMPLE.institucionEducativa,
          grado: ESTUDIANTE_EXAMPLE.grado,
        },
      },
    },
  })
  async legacyAlumno(@Req() req: Request) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const dto = await assertValidDto(EstudianteDto, mapEstudianteBody(body));
    return this.registrations.createEstudiante(dto);
  }

  @Post('registro_eventlisa')
  @HttpCode(200)
  @Throttle(REGISTRATION_THROTTLE)
  @ApiOperation({
    summary: 'Legacy: register Evento ELISA',
    description:
      'Legacy alias for ELISA registration. Accepts JSON or form-urlencoded; `codigo_postal` / `cp` and `email` aliases are supported.',
  })
  @ApiBody({
    type: ElisaDto,
    examples: {
      json: {
        summary: 'JSON (camelCase)',
        value: ELISA_EXAMPLE,
      },
      aliases: {
        summary: 'With legacy field aliases',
        value: {
          nombre: ELISA_EXAMPLE.nombre,
          telefono: ELISA_EXAMPLE.telefono,
          codigo_postal: ELISA_EXAMPLE.codigoPostal,
          email: ELISA_EXAMPLE.correo,
          boletos: '2',
        },
      },
    },
  })
  async legacyElisa(@Req() req: Request) {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const dto = await assertValidDto(ElisaDto, mapElisaBody(body));
    return this.registrations.createElisa(dto);
  }

  @Get('confirmar/:token')
  @ApiOperation({
    summary: 'Legacy: confirm registration',
    description: 'Legacy confirm path; same behavior as GET /api/registrations/confirm/:token.',
  })
  legacyConfirm(@Param('token') token: string) {
    return this.registrations.confirmByToken(token);
  }

  @Get('confirmar_generico/:token')
  @ApiOperation({
    summary: 'Legacy: confirm registration (generic)',
    description: 'Legacy generic confirm path; same behavior as GET /api/registrations/confirm/:token.',
  })
  legacyConfirmGenerico(@Param('token') token: string) {
    return this.registrations.confirmByToken(token);
  }
}
