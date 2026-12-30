import { internalSecretMatches } from '../../common/internal-secret';
import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Headers,
  Query,
  Req,
  UseGuards,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { issueOrderCapabilityToken } from '../auth/order-capability';
import { BanorteReconciliationService } from './banorte-reconciliation.service';
import {
  CompleteManualRefundDto,
  ConfirmPaymentDto,
  CreatePaymentIntentDto,
  CreateRefundDto,
  OrderIdParamDto,
  RefundIdParamDto,
} from './payment.dto';
import { PaymentService } from './payment.service';
import { requestPublicHost, type PublicHostHeaders } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';

@ApiTags('Payments')
@Controller('payments')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly reconciliation: BanorteReconciliationService,
    private readonly tenants: TenantService,
  ) {}

  @Get('config')
  @ApiOperation({ summary: 'Public payment config (Mercado Pago when PAYMENTS_GATEWAY=mercadopago)' })
  async getConfig(
    @Headers() headers: PublicHostHeaders,
    @Query('eventId') eventId?: string,
  ) {
    // La tienda pregunta desde su propio dominio: se responde con la pasarela
    // de ESA organización, no con una global.
    const organization = await this.tenants
      .resolveByHost(requestPublicHost(headers))
      .catch(() => null);
    if (!organization) return this.paymentService.getPublicPaymentConfig();
    return this.paymentService.getPublicPaymentConfigFor(organization.id, eventId || undefined);
  }

  @Get('config/validate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate online payment gateway credentials (MP or Banorte)' })
  validateConfig() {
    return this.paymentService.validatePaymentSetup();
  }

  @Post('intents')
  @ApiOperation({
    summary: 'Legacy Banorte intent (disabled under Mercado Pago; use POST /orders)',
  })
  async createIntent(
    @Body() dto: CreatePaymentIntentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.paymentService.createPaymentIntent({
      ...dto,
      idempotencyKey: dto.idempotencyKey ?? idempotencyKey,
    });
  }

  @Post('confirm')
  @ApiOperation({
    summary: 'Confirm Banorte payment (dev demo only; blocked under Mercado Pago / production)',
  })
  async confirmPayment(@Body() dto: ConfirmPaymentDto) {
    return this.paymentService.confirmBanortePayment(dto);
  }

  @Post(':orderId/refunds')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:refund')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request refund via payment gateway of the order (audited, tenant-scoped)' })
  async createRefund(
    @Param() params: OrderIdParamDto,
    @Body() dto: CreateRefundDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.paymentService.createRefund({
      orderId: params.orderId,
      ...dto,
      requestedBy: user?.email || user?.sub || 'staff',
      idempotencyKey: dto.idempotencyKey ?? idempotencyKey,
    });
  }

  @Post('refunds/:refundId/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:refund')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark pending Banorte-portal refund as completed and release inventory',
  })
  async completeManualRefund(
    @Param() params: RefundIdParamDto,
    @Body() dto: CompleteManualRefundDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.paymentService.completeManualRefund(
      params.refundId,
      user?.email || user?.sub || 'admin',
      dto.banorteReference,
    );
  }

  @Post('refunds/:refundId/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:refund')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retira un reembolso pedido que todavía no se hace' })
  async cancelPendingRefund(@Param() params: RefundIdParamDto, @CurrentUser() user: AuthenticatedUser) {
    return this.paymentService.cancelPendingRefund(params.refundId, user?.email || user?.sub || 'admin');
  }

  @Post('webhooks/mercadopago')
  @ApiOperation({ summary: 'Mercado Pago webhook (payment notifications)' })
  async handleMercadoPagoWebhook(
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, string | undefined>,
    @Headers('x-signature') xSignature?: string,
    @Headers('x-request-id') xRequestId?: string,
  ) {
    return this.paymentService.handleMercadoPagoWebhook({
      body,
      query,
      headers: { 'x-signature': xSignature, 'x-request-id': xRequestId },
    });
  }

  @Post('webhooks/:provider/:accountId')
  @ApiOperation({ summary: 'Aviso de pago de una cuenta de pasarela (URL propia por cuenta)' })
  async handleGatewayAccountWebhook(
    @Param('provider') provider: string,
    @Param('accountId') accountId: string,
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, string | undefined>,
    @Headers() headers: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.paymentService.handleGatewayAccountWebhook(
      provider,
      accountId,
      {
        body,
        rawBody: req.rawBody?.toString('utf8'),
        query,
        headers: {
          ...headers,
          'x-signature': headers['x-signature'],
          'x-request-id': headers['x-request-id'],
        },
      },
      headers['x-signature'],
    );
  }

  @Post('webhooks/banorte')
  @ApiOperation({ summary: 'Banorte IPN / Payworks webhook' })
  async handleBanorteWebhook(
    @Body() body: Record<string, unknown>,
    @Headers('x-banorte-signature') sig?: string,
    @Headers('x-signature') sigAlt?: string,
  ) {
    return this.paymentService.handleBanorteWebhook(body, sig || sigAlt);
  }

  @Post('reconcile/spei')
  @ApiOperation({ summary: 'Reconcile pending SPEI/OXXO (requires X-Internal-Secret)' })
  async reconcileSpei(@Headers('x-internal-secret') internalSecret?: string) {
    if (!internalSecretMatches(internalSecret)) {
      throw new UnauthorizedException('X-Internal-Secret required for reconcile');
    }
    return this.reconciliation.reconcilePendingSpei();
  }

  @Get('webhooks/banorte/return')
  @ApiOperation({
    summary:
      'Return URL after Payworks (redirect handler). completeOrder only on truly local Banorte demo.',
  })
  async payworksReturn(
    @Query('orderId') orderId?: string,
    @Query('result') result?: string,
  ) {
    // Never free-complete via browser return in MP mode, production, or remote "demo".
    const {
      isMercadoPagoOnlyMode,
      isMercadoPagoConfigured,
      getBanorteConfig,
    } = await import('@boletera/payments');

    if (isMercadoPagoOnlyMode() || isMercadoPagoConfigured()) {
      return { ok: false, orderId: orderId ?? null, ignored: 'mercadopago' };
    }

    const cfg = getBanorteConfig();
    const returnHost = (() => {
      try {
        return new URL(cfg.returnUrl).hostname;
      } catch {
        return '';
      }
    })();
    const localReturnHost =
      returnHost === 'localhost' || returnHost === '127.0.0.1';
    const allowEnv = process.env.ALLOW_BANORTE_DEMO_COMPLETE === '1';
    const isTrulyLocalDemo =
      process.env.NODE_ENV !== 'production' &&
      cfg.isDemo &&
      (allowEnv || localReturnHost);

    if (!(result === 'ok' && orderId && isTrulyLocalDemo)) {
      return {
        ok: false,
        orderId: orderId ?? null,
        ignored: isTrulyLocalDemo ? 'result_or_order' : 'non_local_or_not_demo',
      };
    }

    await this.paymentService.completeOrder(orderId, `banorte_return_${Date.now()}`, {
      source: 'banorte_local_demo_return',
    });
    const locator = await this.paymentService.findOrderLocator(orderId);
    return {
      ok: true,
      orderId,
      publicId: locator?.publicId ?? null,
      capabilityToken: locator ? issueOrderCapabilityToken(locator) : null,
    };
  }
}
