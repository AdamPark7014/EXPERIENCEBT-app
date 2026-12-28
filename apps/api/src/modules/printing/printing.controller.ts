import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PRINTER_PROFILES } from './printer-profiles';
import { ConfirmPrintDto, PrintersQueryDto, RenderTestDto, RenderTicketsDto, SavePrinterDto } from './printing.dto';
import { PrintingService } from './printing.service';

@ApiTags('Taquilla / Impresión')
@ApiBearerAuth()
@Controller('taquilla/printing')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@Roles('TAQUILLA', 'PROMOTER', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN')
export class PrintingController {
  constructor(private readonly printing: PrintingService) {}

  @Get('profiles')
  @ApiOperation({ summary: 'Tipos de impresora térmica compatibles' })
  profiles() {
    return PRINTER_PROFILES;
  }

  @Get('printers')
  @ApiOperation({ summary: 'Impresoras de red de la organización' })
  printers(@Query() query: PrintersQueryDto) {
    return this.printing.listPrinters(query.organizationId);
  }

  @Post('printers')
  @HttpCode(200)
  @ApiOperation({ summary: 'Guardar una impresora; si esa dirección ya existe, la actualiza' })
  save(@Body() data: SavePrinterDto) {
    return this.printing.savePrinter(data);
  }

  @Delete('printers/:id')
  @ApiOperation({ summary: 'Quitar una impresora' })
  remove(@Param('id') id: string, @Query() query: PrintersQueryDto) {
    return this.printing.removePrinter(id, query.organizationId);
  }

  @Post('render/test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hoja de prueba en el lenguaje de la impresora (base64)' })
  test(@Body() data: RenderTestDto) {
    return this.printing.renderTest(data);
  }

  @Post('render/tickets')
  @HttpCode(200)
  @Permissions('order:read')
  @ApiOperation({ summary: 'Boletos de una compra en el lenguaje de la impresora (base64)' })
  tickets(@Body() data: RenderTicketsDto) {
    return this.printing.renderTickets(data);
  }

  @Post('confirm')
  @HttpCode(200)
  @Permissions('order:read')
  @ApiOperation({ summary: 'Registrar que los boletos de una compra se imprimieron' })
  confirm(@Body() data: ConfirmPrintDto) {
    return this.printing.confirm(data);
  }
}
