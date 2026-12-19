import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Header,
  Param,
  Post,
  Query,
  Request,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SalesChannel } from '@prisma/client';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  CreateOrderDto,
  ListMineQueryDto,
  OrderCapabilityQueryDto,
  PublicIdParamDto,
  RequestCfdiDto,
} from './orders.dto';
import { OrdersService } from './orders.service';
import { isStaffRole } from '../auth/staff-roles';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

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

  @Get('mine')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('CUSTOMER', 'TAQUILLA', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('order:read')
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
  status(@Param() params: PublicIdParamDto) {
    return this.orders.getStatus(params.publicId);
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
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('CUSTOMER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('order:write')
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
    return this.orders.withCapabilityToken(order);
  }
}
