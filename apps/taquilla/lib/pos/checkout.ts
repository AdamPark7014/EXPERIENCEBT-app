import { apiFetch, NetworkDownError } from '../auth';
import { probeConnectivity } from '../connectivity';
import {
  beginSaleAttempt,
  clearPendingSale,
  createClientSaleId,
  markSaleConfirmed,
  markSaleFailed,
} from './idempotency';
import {
  ensurePosSession,
  getCashierId,
  getSessionId,
  getTerminalId,
  resolveOrgId,
} from './session';
import type { PaymentMethod } from './types';
import { apiErrorMessage } from '@/lib/api-error';

export type PosCheckoutResult = {
  orderId: string;
  publicId: string;
  total: number;
  processingTime: string;
  status: string;
  isComp?: boolean;
  holdExpiresAt?: string;
};

export type ExchangeOrderResult = {
  delta?: number;
  orderId?: string;
  publicId?: string;
  [key: string]: unknown;
};

export async function createPosHold(params: {
  terminalId: string;
  sessionId: string;
  eventId: string;
  offerId?: string;
  seatIds?: string[];
  quantity?: number;
}): Promise<{ holdIds: string[]; expiresAt: string; ttlSeconds: number }> {
  const res = await apiFetch('/taquilla/holds', {
    method: 'POST',
    body: JSON.stringify({ ...params, cashierId: getCashierId() }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ holdIds: string[]; expiresAt: string; ttlSeconds: number }>;
}

export async function releasePosHolds(holdIds: string[], init?: Pick<RequestInit, 'keepalive'>): Promise<void> {
  if (!holdIds.length) return;
  await apiFetch('/taquilla/holds/release', {
    ...init,
    method: 'POST',
    body: JSON.stringify({ holdIds }),
  });
}

const CHECKOUT_TIMEOUT_MS = 12_000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Manda el cobro y, si la respuesta se pierde pero hay internet, vuelve a preguntar con el mismo folio: el API
 * contesta con la venta ya hecha en vez de hacer otra.
 */
async function sendCheckout(body: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await apiFetch('/taquilla/checkout', {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(CHECKOUT_TIMEOUT_MS),
      });
      if (res.status !== 409 || attempt >= 5) return res;
      const { code } = (await res.clone().json().catch(() => ({}))) as { code?: string };
      if (code !== 'SALE_IN_PROGRESS') return res;
    } catch (error) {
      if (!(error instanceof NetworkDownError) || attempt >= 3 || !(await probeConnectivity())) throw error;
    }
    await pause(1_500);
  }
}

export async function posCheckout(params: {
  terminalId: string;
  sessionId: string;
  eventId: string;
  offerId: string;
  quantity?: number;
  /** Varios tipos de boleto en la misma compra. */
  items?: Array<{ offerId: string; quantity: number }>;
  seatIds?: string[];
  holdIds?: string[];
  paymentMethod: PaymentMethod;
  cashierId?: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  isComp?: boolean;
  compReason?: string;
  managerPin?: string;
  discountCode?: string;
  /** Total que vio el cajero: si el precio ya cambió, el API responde PRICE_CHANGED y no vende. */
  expectedTotal?: number;
  clientSaleId?: string;
  /** Voucher de la terminal bancaria física (obligatorios con CARD). */
  cardLast4?: string;
  cardAuthCode?: string;
}): Promise<PosCheckoutResult> {
  const clientSaleId = params.clientSaleId || createClientSaleId();
  beginSaleAttempt({
    clientSaleId,
    terminalId: params.terminalId,
    sessionId: params.sessionId,
  });

  let rejected = false;
  try {
const body = JSON.stringify({
        terminalId: params.terminalId,
        sessionId: params.sessionId,
        checkoutData: {
          eventId: params.eventId,
          offerId: params.offerId,
          quantity: params.quantity,
          items: params.items,
          seatIds: params.seatIds,
          holdIds: params.holdIds,
          paymentMethod: params.paymentMethod,
          cashierId: params.cashierId ?? getCashierId(),
          buyerName: params.buyerName,
          buyerEmail: params.buyerEmail,
          buyerPhone: params.buyerPhone,
          isComp: params.isComp || params.paymentMethod === 'COMP',
          compReason: params.compReason,
          managerPin: params.managerPin,
          discountCode: params.discountCode,
          expectedTotal: params.expectedTotal,
          cardLast4: params.cardLast4,
          cardAuthCode: params.cardAuthCode,
          clientSaleId,
        },
      });
    const res = await sendCheckout(body);
    if (!res.ok) {
      // Rechazo claro del servidor (PIN, cupo, datos): no se vendió nada, así que no queda alerta de venta a medias.
      // Con tarjeta sí queda: el cobro ya pudo pasar en la terminal del banco.
      rejected = params.paymentMethod !== 'CARD' && [400, 403, 404, 409, 422].includes(res.status);
      throw new Error(await res.text());
    }
    const result = (await res.json()) as PosCheckoutResult;
    markSaleConfirmed(result.orderId, result.publicId);
    return result;
  } catch (error) {
    if (rejected) clearPendingSale();
    else markSaleFailed(apiErrorMessage(error, 'No se pudo registrar la venta'));
    throw error;
  }
}

export async function scanTicket(barcode: string): Promise<Record<string, unknown>> {
  const terminalId = getTerminalId() || 'unknown';
  const res = await apiFetch('/taquilla/scan', {
    method: 'POST',
    body: JSON.stringify({ terminalId, barcode }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Record<string, unknown>>;
}

export async function voidOrder(
  orderId: string,
  reason: string,
  managerPin?: string,
): Promise<Record<string, unknown>> {
  const res = await apiFetch('/taquilla/void', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      sessionId: getSessionId(),
      cashierId: getCashierId(),
      reason,
      managerPin,
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Record<string, unknown>>;
}

export async function exchangeOrder(params: {
  orderId: string;
  newOfferId?: string;
  newSeatIds?: string[];
  quantity?: number;
  paymentMethod: 'CASH' | 'CARD';
  managerPin?: string;
}): Promise<ExchangeOrderResult> {
  const { terminalId, sessionId } = await ensurePosSession(resolveOrgId(), getCashierId());
  const res = await apiFetch('/taquilla/exchange', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      terminalId,
      sessionId,
      cashierId: getCashierId(),
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<ExchangeOrderResult>;
}
