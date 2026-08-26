import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { ScanDto, type ScanFiltro } from './scan.dto';
import { ScanResult, ScanService } from './scan.service';

/** Zebra / legacy form posts may send `qr_input` or `code`. */
export class ScanFormDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  qr_input?: string;

  @IsOptional()
  @IsString()
  qr_data?: string;

  @IsOptional()
  @IsString()
  modo?: string;

  /** Live Flask door filter. */
  @IsOptional()
  @IsString()
  filtro?: string;

  @IsOptional()
  @IsString()
  tipo_filtro?: string;
}

type EscanearReady = { ok: true; ready: true };

const SCAN_CODE_EXAMPLE = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

const SCAN_API_EXAMPLE: ScanDto = {
  code: SCAN_CODE_EXAMPLE,
  modo: 'entrada',
  filtro: 'TODOS',
};

/**
 * Smoke (no unit tests):
 * - POST /api/scan { "code": "…" } → ScanResult
 * - GET  /api/scan?code=… → ScanResult
 * - GET  /escanear → { ok:true, ready:true }; GET /escanear?code=… → ScanResult
 * - POST /escanear | /validar body.code | qr_input | qr_data → ScanResult
 * - GET  /validar?code=… | /validar/:uuid → ScanResult
 */
@ApiTags('scan')
@Controller()
export class ScanController {
  constructor(private readonly scanService: ScanService) {}

  @Post('api/scan')
  @ApiOperation({
    summary: 'Scan QR code (API)',
    description:
      'Validates / checks in a registration by QR payload or UUID. Default modo is entrada. Optional filtro mirrors live Zebra tipo_filtro.',
  })
  @ApiBody({
    type: ScanDto,
    examples: {
      entrada: {
        summary: 'Check-in (entrada)',
        value: SCAN_API_EXAMPLE,
      },
      salida: {
        summary: 'Check-out (salida)',
        value: { code: SCAN_CODE_EXAMPLE, modo: 'salida' },
      },
      filtroEmpresario: {
        summary: 'Door filter EMPRESARIO',
        value: {
          code: SCAN_CODE_EXAMPLE,
          modo: 'entrada',
          filtro: 'EMPRESARIO',
        },
      },
      codeOnly: {
        summary: 'Code only (modo defaults to entrada)',
        value: { code: SCAN_CODE_EXAMPLE },
      },
    },
  })
  scanApi(@Body() dto: ScanDto): Promise<ScanResult> {
    return this.scanService.scan(
      dto.code,
      dto.modo ?? 'entrada',
      dto.filtro ?? 'TODOS',
    );
  }

  @Get('api/scan')
  @ApiOperation({
    summary: 'Scan QR code via query (API)',
    description: 'Same as POST /api/scan but passes the code as a query parameter.',
  })
  @ApiQuery({
    name: 'code',
    required: false,
    example: SCAN_CODE_EXAMPLE,
    description: 'Registration UUID or QR payload',
  })
  @ApiQuery({
    name: 'modo',
    required: false,
    example: 'entrada',
    description: 'entrada | salida',
  })
  @ApiQuery({
    name: 'filtro',
    required: false,
    example: 'TODOS',
    description: 'TODOS | ALUMNO | EMPRESARIO | ELISA_CARRILLO',
  })
  scanApiQuery(
    @Query('code') code?: string,
    @Query('modo') modo?: string,
    @Query('filtro') filtro?: string,
    @Query('tipo_filtro') tipoFiltro?: string,
  ): Promise<ScanResult> {
    return this.scanService.scan(
      this.trimCode(code),
      this.parseModo(modo),
      this.parseFiltro(filtro ?? tipoFiltro),
    );
  }

  @Get('escanear')
  @ApiOperation({
    summary: 'Legacy scanner page / scan via query',
    description:
      'Without `code`, returns ready status for the scanner UI. With `code`, performs a scan.',
  })
  @ApiQuery({
    name: 'code',
    required: false,
    example: SCAN_CODE_EXAMPLE,
    description: 'Optional registration UUID or QR payload',
  })
  async escanearGet(
    @Query('code') code?: string,
    @Query('modo') modo?: string,
    @Query('filtro') filtro?: string,
    @Query('tipo_filtro') tipoFiltro?: string,
  ): Promise<ScanResult | EscanearReady> {
    const trimmed = this.trimCode(code);
    if (trimmed) {
      return this.scanService.scan(
        trimmed,
        this.parseModo(modo),
        this.parseFiltro(filtro ?? tipoFiltro),
      );
    }
    return { ok: true, ready: true };
  }

  @Post('escanear')
  @ApiOperation({
    summary: 'Legacy scan (escanear)',
    description:
      'Zebra / legacy scanner POST. Accepts `code`, `qr_input`, or `qr_data` plus optional `modo` / `tipo_filtro`.',
  })
  @ApiBody({
    type: ScanFormDto,
    examples: {
      code: {
        summary: 'Modern field',
        value: { code: SCAN_CODE_EXAMPLE },
      },
      qrInput: {
        summary: 'Zebra qr_input',
        value: { qr_input: SCAN_CODE_EXAMPLE },
      },
      qrData: {
        summary: 'Legacy qr_data + door filter',
        value: {
          qr_data: SCAN_CODE_EXAMPLE,
          modo: 'entrada',
          tipo_filtro: 'EMPRESARIO',
        },
      },
    },
  })
  escanearPost(@Body() body: ScanFormDto): Promise<ScanResult> {
    return this.scanService.scan(
      this.extractCode(body),
      this.parseModo(body?.modo),
      this.parseFiltro(body?.filtro ?? body?.tipo_filtro),
    );
  }

  @Post('validar')
  @ApiOperation({
    summary: 'Legacy validate / scan (validar)',
    description:
      'Legacy validate POST. Accepts `code`, `qr_input`, or `qr_data` in the body.',
  })
  @ApiBody({
    type: ScanFormDto,
    examples: {
      code: {
        summary: 'Modern field',
        value: { code: SCAN_CODE_EXAMPLE },
      },
      qrInput: {
        summary: 'Zebra qr_input',
        value: { qr_input: SCAN_CODE_EXAMPLE },
      },
      qrData: {
        summary: 'Legacy qr_data',
        value: { qr_data: SCAN_CODE_EXAMPLE },
      },
    },
  })
  validarPost(@Body() body: ScanFormDto): Promise<ScanResult> {
    return this.scanService.scan(
      this.extractCode(body),
      this.parseModo(body?.modo),
      this.parseFiltro(body?.filtro ?? body?.tipo_filtro),
    );
  }

  @Get('validar')
  @ApiOperation({
    summary: 'Legacy validate via query',
    description: 'Validates / scans using `?code=` query parameter.',
  })
  @ApiQuery({
    name: 'code',
    required: false,
    example: SCAN_CODE_EXAMPLE,
    description: 'Registration UUID or QR payload',
  })
  validarQuery(
    @Query('code') code?: string,
    @Query('modo') modo?: string,
    @Query('filtro') filtro?: string,
  ): Promise<ScanResult> {
    return this.scanService.scan(
      this.trimCode(code),
      this.parseModo(modo),
      this.parseFiltro(filtro),
    );
  }

  @Get('validar/:uuid')
  @ApiOperation({
    summary: 'Legacy validate by path UUID',
    description: 'Validates / scans using the UUID path segment.',
  })
  validarByUuid(
    @Param('uuid') uuid: string,
    @Query('modo') modo?: string,
    @Query('filtro') filtro?: string,
  ): Promise<ScanResult> {
    return this.scanService.scan(
      this.trimCode(uuid),
      this.parseModo(modo),
      this.parseFiltro(filtro),
    );
  }

  private trimCode(value?: string | null): string {
    return (value ?? '').trim();
  }

  private extractCode(body?: ScanFormDto): string {
    return this.trimCode(body?.code ?? body?.qr_input ?? body?.qr_data);
  }

  private parseModo(value?: string | null): 'entrada' | 'salida' {
    return (value ?? '').trim().toLowerCase() === 'salida'
      ? 'salida'
      : 'entrada';
  }

  private parseFiltro(value?: string | null): ScanFiltro {
    const v = (value ?? 'TODOS').trim().toUpperCase();
    if (v === 'ALUMNO' || v === 'EMPRESARIO' || v === 'ELISA_CARRILLO') {
      return v;
    }
    return 'TODOS';
  }
}
