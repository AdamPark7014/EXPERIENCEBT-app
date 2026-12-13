/**
 * CentumPay — pagos a distancia (liga de pago).
 *
 * Flujo, igual de estricto que el de Mercado Pago:
 *   createIntent  → crea el cobro y devuelve la liga; el comprador paga en
 *                   CentumPay y vuelve a la orden en SU tienda.
 *   handleWebhook → valida que el aviso sea de CentumPay con las llaves de la
 *                   cuenta y luego CONSULTA el cobro a la API. El cuerpo del
 *                   aviso nunca decide que una orden está pagada.
 *   capture       → consulta el cobro (camino síncrono).
 *   refund        → devolución total o parcial, desde la cuenta que cobró.
 *
 * Solo cobra con una cuenta del panel (llaves del cliente o del evento); no
 * hay llaves globales. Rutas, cabeceras y campos salen de `centumpay/contract`.
 */
import { CENTUMPAY_CONTRACT, type CentumPayContract, type CentumPayCredentials } from '../centumpay/contract';
import { totpCode } from '../centumpay/totp';
import { PaymentError } from '../errors';
import { gatewayWebhookUrl, type GatewayAccount } from '../gateway/account';
import type {
  PaymentCaptureResult,
  PaymentContext,
  PaymentIntentResult,
  PaymentProvider,
  RefundResult,
  SalesChannelType,
  WebhookResult,
} from '../types';
import { resolveContextMoney } from '../types';

/** Lo que la API le pasa al proveedor desde el controlador del aviso. */
export type CentumPayWebhookPayload = {
  body: unknown;
  /** Cuerpo tal como llegó, para validar la firma byte por byte. */
  rawBody?: string;
  headers: Record<string, string | undefined>;
};

function pendingTtlMs(): number {
  const fromEnv = Number(process.env.MP_PENDING_TTL_HOURS);
  const hours = Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 24;
  return hours * 60 * 60 * 1000;
}

export class CentumPayProvider implements PaymentProvider {
  readonly id = 'centumpay' as const;
  readonly supportedChannels: SalesChannelType[] = ['WEB', 'API'];

  constructor(private readonly contract: CentumPayContract = CENTUMPAY_CONTRACT) {}

  private credentials(account?: GatewayAccount): CentumPayCredentials {
    if (!this.contract.confirmed) {
      throw new PaymentError(
        'NOT_CONFIGURED',
        'CentumPay está pendiente de homologación: falta confirmar su API (docs/PASARELAS.md).',
      );
    }
    const c = account?.credentials ?? {};
    const creds = {
      apiKey: (c.apiKey ?? '').trim(),
      apiSecret: (c.apiSecret ?? '').trim(),
      apiTotp: (c.apiTotp ?? '').trim(),
    };
    if (!account || !creds.apiKey || !creds.apiSecret || !creds.apiTotp) {
      throw new PaymentError(
        'NOT_CONFIGURED',
        'CentumPay no tiene llaves en esta cuenta: complétalas en el panel.',
      );
    }
    return creds;
  }

  private async call<T>(
    account: GatewayAccount,
    creds: CentumPayCredentials,
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<T> {
    const rawBody = body === undefined ? '' : JSON.stringify(body);
    const totp = totpCode(creds.apiTotp, this.contract.totp);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(rawBody ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      ...this.contract.authHeaders(creds, totp, { method, path, rawBody }),
    };
    const base = (account.testMode ? this.contract.baseUrl.test : this.contract.baseUrl.live).replace(
      /\/$/,
      '',
    );
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: rawBody || undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const textBody = await res.text();
    let data: unknown = null;
    try {
      data = textBody ? JSON.parse(textBody) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const message = (data as { message?: unknown } | null)?.message;
      throw new PaymentError(
        'PROVIDER_ERROR',
        `CentumPay: ${typeof message === 'string' ? message : `respondió ${res.status}`}`,
      );
    }
    return data as T;
  }

  async createIntent(ctx: PaymentContext): Promise<PaymentIntentResult> {
    const account = ctx.account;
    const creds = this.credentials(account);
    const money = resolveContextMoney(ctx);
    if (money.amountMinor <= 0) {
      throw new PaymentError('INVALID_AMOUNT', 'El monto debe ser mayor a cero');
    }
    const publicId = String(ctx.metadata?.publicId ?? ctx.orderId);
    const eventName = ctx.metadata?.eventName?.trim() || 'Boletos';
    const expiresAt = new Date(Date.now() + pendingTtlMs());
    const response = await this.call<unknown>(
      account!,
      creds,
      'POST',
      this.contract.createCharge.path,
      this.contract.createCharge.body({
        orderId: ctx.orderId,
        publicId,
        amount: Number((money.amountMinor / 100).toFixed(2)),
        currency: money.currency,
        description: `${eventName} · orden ${publicId}`,
        buyerName: ctx.buyerName,
        buyerEmail: ctx.buyerEmail,
        returnUrl: `${account!.webUrl.replace(/\/$/, '')}/orders/${encodeURIComponent(publicId)}`,
        webhookUrl: gatewayWebhookUrl(account!),
        expiresAt,
        statementDescriptor: account!.statementDescriptor,
      }),
      ctx.idempotencyKey,
    );
    const charge = this.contract.createCharge.parse(response);
    if (!charge.id || !charge.payUrl) {
      throw new PaymentError('PROVIDER_ERROR', 'CentumPay no devolvió la liga de pago');
    }
    return {
      intentId: charge.id,
      externalId: charge.id,
      redirectUrl: charge.payUrl,
      status: 'requires_action',
      metadata: {
        type: 'CENTUMPAY',
        chargeId: charge.id,
        // Para «reintentar pago» desde la orden sin crear otro cobro.
        redirectUrl: charge.payUrl,
        expiresAt: expiresAt.toISOString(),
        test: Boolean(account!.testMode),
      },
    };
  }

  async capture(
    intentId: string,
    _externalId?: string,
    account?: GatewayAccount,
  ): Promise<PaymentCaptureResult> {
    const creds = this.credentials(account);
    const charge = this.contract.getCharge.parse(
      await this.call<unknown>(account!, creds, 'GET', this.contract.getCharge.path(intentId)),
    );
    if (charge.status !== 'completed') {
      return {
        success: false,
        externalId: intentId,
        errorCode: 'AWAITING_CONFIRMATION',
        error: 'El pago aún no está confirmado en CentumPay',
      };
    }
    return { success: true, externalId: charge.id || intentId, paidAt: charge.paidAt ?? new Date() };
  }

  async refund(paymentId: string, amount: number, account?: GatewayAccount): Promise<RefundResult> {
    try {
      const creds = this.credentials(account);
      const response = await this.call<unknown>(
        account!,
        creds,
        'POST',
        this.contract.refund.path(paymentId),
        this.contract.refund.body(amount > 0 ? Number(amount.toFixed(2)) : 0),
        `refund-${paymentId}-${amount}`,
      );
      const { refundId } = this.contract.refund.parse(response);
      return { success: true, refundId: refundId || `centumpay_${paymentId}` };
    } catch (error) {
      return {
        success: false,
        refundId: '',
        errorCode: 'PROVIDER_ERROR',
        error: error instanceof Error ? error.message : 'Error al reembolsar',
      };
    }
  }

  async handleWebhook(
    payload: unknown,
    _signature?: string,
    account?: GatewayAccount,
  ): Promise<WebhookResult> {
    const creds = this.credentials(account);
    const { body, rawBody, headers } = (payload ?? {}) as Partial<CentumPayWebhookPayload>;
    const lower = Object.fromEntries(
      Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const raw = rawBody ?? JSON.stringify(body ?? {});
    if (!this.contract.webhook.verify({ rawBody: raw, headers: lower, creds })) {
      throw new PaymentError('INVALID_SIGNATURE', 'Aviso de CentumPay con firma inválida');
    }
    const chargeId = this.contract.webhook.chargeId(body);
    if (!chargeId) return { status: 'pending' };

    // Fuente de verdad: la API de CentumPay, nunca el cuerpo del aviso.
    const charge = this.contract.getCharge.parse(
      await this.call<unknown>(account!, creds, 'GET', this.contract.getCharge.path(chargeId)),
    );
    return {
      orderId: charge.orderReference || undefined,
      intentId: charge.id || chargeId,
      status: charge.status,
    };
  }
}
