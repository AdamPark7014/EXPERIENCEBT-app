import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Request,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OrderStatus, SalesChannel } from '@prisma/client';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  ClaimOrdersDto,
  CreateOrderDto,
  ListMineQueryDto,
  OrderCapabilityQueryDto,
  PublicIdParamDto,
  RecoverOrdersDto,
  RequestCfdiDto,
} from './orders.dto';
import { OrdersService } from './orders.service';
import { OrderRecoveryService } from './order-recovery.service';
import { requestPublicHost, type PublicHostHeaders } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';
import { CentumPayReconcileService } from '../payment/centumpay-reconcile.service';
import { isStaffRole } from '../auth/staff-roles';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly recovery: OrderRecoveryService,
    private readonly tenants: TenantService,
    private readonly payments: CentumPayReconcileService,
  ) {}

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Create order from active holds (idempotent). Returns capabilityToken for buyer GETs.',
  })
  create(
    @Body() body: CreateOrderDto,
    @Request() req: { user?: Pick<AuthenticatedUser, 'sub' | 'role'> },
    @Headers('x-channel') channelHeader?: string,
    @Headers('x-cashier-id') cashierId?: string,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('x-forwarded-for') forwardedFor?: string,
  ) {
    // Ruta pública: solo el personal puede vender por taquilla, en efectivo o en cortesía.
    // Sin sesión de personal, la orden es siempre WEB y se cobra con la pasarela.
    const staff = isStaffRole(req.user?.role);
    const method = (body.paymentMethod ?? '').toUpperCase();
    if (!staff && (body.isComp === true || method === 'CASH' || method === 'COMP')) {
      throw new ForbiddenException('Método de pago no disponible en línea.');
    }
    const channel =
      staff && channelHeader?.toUpperCase() === 'TAQUILLA'
        ? SalesChannel.TAQUILLA
        : SalesChannel.WEB;
    return this.orders.createOrder({
      ...body,
      userId: staff ? (body.userId ?? req.user?.sub) : req.user?.sub,
      placedByUserId: staff ? undefined : req.user?.sub,
      channel,
      cashierId: staff ? cashierId : undefined,
      idempotencyKey,
      ipAddress: forwardedFor?.split(',')[0]?.trim(),
    });
  }

  /**
   * «Recuperar mis boletos»: manda al comprador un solo correo con el enlace (y una
   * llave nueva) de cada compra completada (máx. 10, en la organización del host).
   * Siempre 202 `{ ok: true }`: no revela si el correo tiene compras.
   * Límites: 60 cada 15 min por IP (429); por correo, un envío cada 15 min y 3 al día
   * (silenciosos). Las compras van todas en un solo correo.
   */
  @Post('recover')
  @HttpCode(HttpStatus.ACCEPTED)
  // Laxo por IP (NAT de operador: muchos teléfonos comparten una); manda el tope por correo.
  @Throttle({ default: { limit: 60, ttl: 15 * 60_000 } })
  @ApiOperation({ summary: 'Reenvía los enlaces de las compras de un correo (sin revelar si existen)' })
  @ApiResponse({ status: 202, description: '{ ok: true } siempre, haya o no compras' })
  @ApiResponse({ status: 429, description: 'Demasiadas peticiones desde esta IP' })
  async recover(@Body() body: RecoverOrdersDto, @Headers() headers: PublicHostHeaders) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    this.recovery.request(tenant.id, body.email);
    return { ok: true as const };
  }

  @Post('recover/app')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 60, ttl: 15 * 60_000 } })
  @ApiOperation({ summary: 'Lo mismo desde la app ExperienceBT: las compras del correo con todos los clientes' })
  recoverFromApp(@Body() body: RecoverOrdersDto) {
    this.recovery.request(null, body.email);
    return { ok: true as const };
  }

  @Post('claim')
  @HttpCode(HttpStatus.OK)
  // Boletos personales: cualquier cuenta compra para sí misma, también el personal de puerta o el organizador.
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Liga a la cuenta las compras que el teléfono ya tiene (publicId + llave del enlace)' })
  claim(@Request() req: { user: { sub: string } }, @Body() body: ClaimOrdersDto) {
    return this.orders.claimForUser(req.user.sub, body.orders);
  }

  @Get('mine')
  // Boletos personales: cualquier cuenta compra para sí misma, también el personal de puerta o el organizador.
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List orders for the authenticated buyer (includes capabilityToken)' })
  myOrders(
    @Request() req: { user: { sub: string } },
    @Query() query: ListMineQueryDto,
  ) {
    return this.orders.listForUser(req.user.sub, query.limit, query.offset);
  }

  @Get(':publicId/status')
  @ApiOperation({ summary: 'Public order status (no PII; no capability token required)' })
  async status(@Param() params: PublicIdParamDto) {
    const order = await this.orders.getStatus(params.publicId);
    if (order.status === OrderStatus.PENDING) this.payments.esperando(order.publicId);
    return order;
  }

  @Get(':publicId/qrcodes')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiQuery({ name: 'token', required: false, description: 'Order capability token from checkout' })
  @ApiOperation({ summary: 'QR payloads for completed order tickets (capability or session)' })
  async qrcodes(
    @Param() params: PublicIdParamDto,
    @Query() query: OrderCapabilityQueryDto,
    @Request() req: { user?: AuthenticatedUser },
  ) {
    await this.orders.assertSensitiveOrderAccess(params.publicId, {
      token: query.token,
      user: req.user,
    });
    return this.orders.getQrCodesForOrder(params.publicId);
  }

  @Get(':publicId/passes')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'token', required: false, description: 'Order capability token from checkout' })
  @ApiOperation({ summary: 'Llaves del QR dinámico de cada boleto (capability o sesión)' })
  async passes(
    @Param() params: PublicIdParamDto,
    @Query() query: OrderCapabilityQueryDto,
    @Request() req: { user?: AuthenticatedUser },
  ) {
    await this.orders.assertSensitiveOrderAccess(params.publicId, {
      token: query.token,
      user: req.user,
    });
    return this.orders.getPassesForOrder(params.publicId);
  }

  @Get(':publicId/tickets.pdf')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Content-Type', 'application/pdf')
  @ApiQuery({ name: 'token', required: false, description: 'Order capability token from checkout' })
  @ApiOperation({ summary: 'Download ticket PDF (capability or session)' })
  async ticketsPdf(
    @Param() params: PublicIdParamDto,
    @Query() query: OrderCapabilityQueryDto,
    @Request() req: { user?: AuthenticatedUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.orders.assertSensitiveOrderAccess(params.publicId, {
      token: query.token,
      user: req.user,
    });
    const buf = await this.orders.buildTicketsPdf(params.publicId);
    res.set({
      'Content-Disposition': `attachment; filename="boletera-${params.publicId}.pdf"`,
    });
    return new StreamableFile(buf);
  }

  @Post(':publicId/cfdi')
  // La factura es de quien compró, sea cual sea su tipo de cuenta (el servicio lo comprueba).
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request CFDI for own completed order' })
  requestCfdi(
    @Param() params: PublicIdParamDto,
    @Request() req: { user: { sub: string } },
    @Body() body: RequestCfdiDto,
  ) {
    return this.orders.requestCfdiForBuyer(params.publicId, req.user.sub, body);
  }

  @Get(':publicId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiQuery({ name: 'token', required: false, description: 'Order capability token from checkout' })
  @ApiOperation({ summary: 'Order detail by public id (capability or session)' })
  async get(
    @Param() params: PublicIdParamDto,
    @Query() query: OrderCapabilityQueryDto,
    @Request() req: { user?: AuthenticatedUser },
  ) {
    await this.orders.assertSensitiveOrderAccess(params.publicId, {
      token: query.token,
      user: req.user,
    });
    const order = await this.orders.getByPublicId(params.publicId);
    const seasonPass = await this.orders.seasonPassOf(order.seasonPassPurchaseId);
    return { ...this.orders.withCapabilityToken(order), ...(seasonPass ? { seasonPass } : {}) };
  }
}
