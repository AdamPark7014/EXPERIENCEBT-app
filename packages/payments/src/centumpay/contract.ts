/**
 * CONTRATO DE LA API DE CENTUMPAY — el ÚNICO archivo que falta llenar.
 *
 * Todo lo demás ya está hecho y probado: llaves cifradas por cliente y por
 * evento, formulario en el panel, creación del cobro, regreso del comprador a
 * su tienda, aviso de pago por cuenta, consulta de estado y devolución
 * (`providers/centumpay.provider.ts`). Ese código no sabe nada de rutas ni de
 * cabeceras: se las pide a este contrato.
 *
 * La API de CentumPay no tiene documentación pública; vive en su portal:
 * CentumPay → Pagos a distancia → Documentación. Con esa pantalla abierta se
 * llenan los puntos marcados «CONFIRMAR» y se pone `confirmed: true`. Mientras
 * esté en `false` el proveedor NO se registra y la venta en línea con
 * CentumPay sigue cerrada: nada de aquí cobra a ciegas.
 *
 * Guía paso a paso: docs/PASARELAS.md.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { WebhookStatus } from '../types';
import type { TotpOptions } from './totp';

export type CentumPayCredentials = { apiKey: string; apiSecret: string; apiTotp: string };

export type CentumPayRequest = {
  method: 'GET' | 'POST';
  path: string;
  /** Cuerpo ya serializado ('' en GET): es lo que se firma, byte por byte. */
  rawBody: string;
};

export type CentumPayChargeInput = {
  /** Id interno de la orden: vuelve en el aviso y en la consulta. */
  orderId: string;
  publicId: string;
  amount: number;
  currency: string;
  description: string;
  buyerName: string;
  buyerEmail: string;
  /** A dónde vuelve el comprador (su propia tienda). */
  returnUrl: string;
  /** A dónde avisa CentumPay (URL propia de la cuenta). */
  webhookUrl: string;
  expiresAt: Date;
  statementDescriptor?: string;
};

export type CentumPayCharge = {
  id: string;
  /** Liga a la que se manda al comprador. */
  payUrl?: string;
  orderReference?: string;
  status: WebhookStatus;
  paidAt?: Date;
};

export type CentumPayContract = {
  /** `true` solo cuando cada punto «CONFIRMAR» se revisó contra la documentación. */
  confirmed: boolean;
  baseUrl: { live: string; test: string };
  totp: Pick<TotpOptions, 'digits' | 'periodSeconds' | 'algorithm'>;
  /** Cabeceras de autenticación de cada llamada. */
  authHeaders(
    creds: CentumPayCredentials,
    totp: string,
    request: CentumPayRequest,
  ): Record<string, string>;
  createCharge: {
    path: string;
    body(input: CentumPayChargeInput): Record<string, unknown>;
    parse(response: unknown): CentumPayCharge;
  };
  getCharge: {
    path(chargeId: string): string;
    parse(response: unknown): CentumPayCharge;
  };
  refund: {
    path(chargeId: string): string;
    /** `amount` 0 = devolución total. */
    body(amount: number): Record<string, unknown>;
    parse(response: unknown): { refundId: string };
  };
  webhook: {
    /** ¿El aviso viene de CentumPay? Se valida con las llaves de ESA cuenta. */
    verify(input: {
      rawBody: string;
      headers: Record<string, string | undefined>;
      creds: CentumPayCredentials;
    }): boolean;
    /** Id del cobro dentro del aviso; el estado se consulta después a la API. */
    chargeId(body: unknown): string | undefined;
  };
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : typeof value === 'number' ? String(value) : undefined;
}

/** CONFIRMAR: nombres exactos de los estados de CentumPay. */
export function mapCentumPayStatus(status: unknown): WebhookStatus {
  switch (String(status ?? '').toLowerCase()) {
    case 'paid':
    case 'approved':
    case 'completed':
    case 'pagado':
    case 'aprobado':
      return 'completed';
    case 'declined':
    case 'rejected':
    case 'failed':
    case 'rechazado':
      return 'failed';
    case 'cancelled':
    case 'canceled':
    case 'cancelado':
      return 'cancelled';
    case 'expired':
    case 'vencido':
      return 'expired';
    default:
      return 'pending';
  }
}

function parseCharge(response: unknown): CentumPayCharge {
  // CONFIRMAR: nombres de campos de la respuesta.
  const root = record(response);
  const data = record(root.data ?? root);
  const id = text(data.id) ?? text(data.reference) ?? '';
  const paidAt = text(data.paid_at);
  return {
    id,
    payUrl: text(data.payment_url) ?? text(data.url),
    orderReference: text(data.external_reference) ?? text(data.order_id),
    status: mapCentumPayStatus(data.status),
    paidAt: paidAt ? new Date(paidAt) : undefined,
  };
}

/**
 * Valores PROVISIONALES: forma habitual de una API de ligas de pago, para que
 * el flujo completo se pueda probar con un servidor falso. Ninguno está
 * confirmado contra la documentación.
 */
export const CENTUMPAY_CONTRACT: CentumPayContract = {
  confirmed: false,

  // CONFIRMAR: URL base de producción y de pruebas.
  baseUrl: {
    live: 'https://centumpay.centum.mx/api',
    test: 'https://centumpay.centum.mx/api',
  },

  // CONFIRMAR: dígitos, periodo y algoritmo del código temporal.
  totp: { digits: 6, periodSeconds: 30, algorithm: 'sha1' },

  // CONFIRMAR: nombres de cabeceras y qué se firma con API SECRET.
  authHeaders(creds, totp, request) {
    const signature = createHmac('sha256', creds.apiSecret)
      .update(`${request.method}\n${request.path}\n${request.rawBody}\n${totp}`)
      .digest('hex');
    return {
      'X-Api-Key': creds.apiKey,
      'X-Api-Totp': totp,
      'X-Api-Signature': signature,
    };
  },

  createCharge: {
    // CONFIRMAR: ruta y campos para crear la liga de pago.
    path: '/v1/payment-links',
    body: (input) => ({
      amount: input.amount,
      currency: input.currency,
      description: input.description,
      external_reference: input.orderId,
      customer: { name: input.buyerName, email: input.buyerEmail },
      return_url: input.returnUrl,
      notification_url: input.webhookUrl,
      expires_at: input.expiresAt.toISOString(),
      statement_descriptor: input.statementDescriptor,
    }),
    parse: parseCharge,
  },

  getCharge: {
    // CONFIRMAR: ruta para consultar un cobro.
    path: (chargeId) => `/v1/payment-links/${encodeURIComponent(chargeId)}`,
    parse: parseCharge,
  },

  refund: {
    // CONFIRMAR: ruta y cuerpo de la devolución (total y parcial).
    path: (chargeId) => `/v1/payment-links/${encodeURIComponent(chargeId)}/refunds`,
    body: (amount) => (amount > 0 ? { amount } : {}),
    parse: (response) => {
      const data = record(record(response).data ?? response);
      return { refundId: text(data.id) ?? '' };
    },
  },

  webhook: {
    // CONFIRMAR: cabecera de firma y qué se firma en el aviso de pago.
    verify({ rawBody, headers, creds }) {
      const given = headers['x-signature'] ?? headers['x-api-signature'];
      if (!given) return false;
      const expected = createHmac('sha256', creds.apiSecret).update(rawBody).digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(given.trim().toLowerCase(), 'utf8');
      return a.length === b.length && timingSafeEqual(a, b);
    },
    // CONFIRMAR: dónde viene el id del cobro en el aviso.
    chargeId(body) {
      const root = record(body);
      const data = record(root.data ?? root);
      return text(data.id) ?? text(data.reference);
    },
  },
};
