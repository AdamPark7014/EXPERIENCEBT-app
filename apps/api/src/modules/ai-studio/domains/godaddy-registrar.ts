import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * Compra de dominios en GoDaddy (API Domains v3 con token personal).
 *
 * Flujo oficial (developer.godaddy.com → «Register a domain»):
 *   1. GET  /v3/domains/check-availability?domain=…        → { available }
 *   2. POST /v3/domains/registration-quotes {domain,period} → quoteToken, expiresAt, requiredAgreements, items[].price
 *   3. POST /v3/domains/registrations (Idempotency-Key)     → 202 { registrationId }
 *      body: { quoteToken, domain, period, consent: { agreementTypes, agreedAt } }
 *   4. GET  /v3/domains/registrations/{id}                  → status CONFIRMED|EXECUTING|COMPLETED|FAILED
 *
 * El token necesita el permiso `domains.domain:create`; la cuenta, un método de pago y los datos del
 * titular guardados en su perfil. Cobra a la tarjeta de la cuenta y no es reembolsable.
 * Los precios vienen en micro-unidades (11.99 USD = 11990000).
 */
export type GdAgreement = { agreementType: string; title?: string; url?: string };

export type GdQuote = {
  quoteToken: string;
  expiresAt: string | null;
  domain: string;
  period: number;
  /** Precio en unidades normales, con 2 decimales (p. ej. "11.99"). */
  price: string;
  currency: string;
  agreements: GdAgreement[];
};

export function microsToPrice(micros: unknown): string | null {
  const n = typeof micros === 'number' ? micros : Number(micros);
  if (!Number.isFinite(n) || n < 0) return null;
  return (n / 1_000_000).toFixed(2);
}

export class GoDaddyRegistrar {
  private readonly logger = new Logger('GoDaddyRegistrar');

  private get base() {
    return (process.env.GODADDY_API_BASE ?? 'https://api.godaddy.com').trim().replace(/\/+$/, '');
  }

  /** Solo con token personal (la API v3 de registro usa Bearer). */
  private get pat() {
    const explicit = (process.env.GODADDY_PAT ?? '').trim();
    if (explicit) return explicit;
    const key = (process.env.GODADDY_API_KEY ?? '').trim();
    const secret = (process.env.GODADDY_API_SECRET ?? '').trim();
    return key && !secret ? key : '';
  }

  configured(): boolean {
    return Boolean(this.pat) && process.env.GODADDY_REGISTRAR_DISABLED !== '1';
  }

  private async call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: T }> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.pat}`,
        accept: 'application/json',
        'content-type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg =
        (data && typeof data === 'object' && 'message' in data ? String((data as { message: unknown }).message) : '') ||
        text.slice(0, 160);
      this.logger.warn(`${method} ${path}: HTTP ${res.status} ${msg}`);
      const hint =
        res.status === 401
          ? ' (token inválido o vencido)'
          : res.status === 403
            ? ' (el token no tiene permiso para comprar dominios: domains.domain:create)'
            : '';
      throw new Error(`GoDaddy: HTTP ${res.status}${hint}${msg ? ` · ${msg}` : ''}`);
    }
    return { status: res.status, data: data as T };
  }

  async available(domain: string): Promise<boolean> {
    const { data } = await this.call<{ available?: boolean }>(
      'GET',
      `/v3/domains/check-availability?domain=${encodeURIComponent(domain)}`,
    );
    return data?.available === true;
  }

  async quote(domain: string, period = 1): Promise<GdQuote> {
    const { data } = await this.call<{
      quoteToken?: string;
      expiresAt?: string;
      requiredAgreements?: GdAgreement[];
      items?: Array<{ domain?: string; period?: number; price?: number; currency?: string }>;
    }>('POST', '/v3/domains/registration-quotes', { domain, period });
    const item = data?.items?.find((i) => i.domain?.toLowerCase() === domain) ?? data?.items?.[0];
    const price = microsToPrice(item?.price);
    if (!data?.quoteToken || !price) throw new Error('GoDaddy no devolvió cotización para ese dominio.');
    return {
      quoteToken: data.quoteToken,
      expiresAt: data.expiresAt ?? null,
      domain,
      period: item?.period ?? period,
      price,
      currency: item?.currency ?? 'USD',
      agreements: Array.isArray(data.requiredAgreements) ? data.requiredAgreements : [],
    };
  }

  /** Compra con la cotización vigente. `agreedAt` es el momento en que la persona confirmó en el panel. */
  async register(q: GdQuote, agreedAt: Date): Promise<{ registrationId: string | null; status: number }> {
    const { status, data } = await this.call<{ registrationId?: string }>(
      'POST',
      '/v3/domains/registrations',
      {
        quoteToken: q.quoteToken,
        domain: q.domain,
        period: q.period,
        consent: {
          agreementTypes: q.agreements.map((a) => a.agreementType),
          agreedAt: agreedAt.toISOString(),
        },
      },
      { 'Idempotency-Key': randomUUID() },
    );
    return { registrationId: data?.registrationId ?? null, status };
  }

  async registrationStatus(registrationId: string): Promise<{ status: string; domain?: string; expiresAt?: string }> {
    const { data } = await this.call<{ status: string; domain?: string; expiresAt?: string }>(
      'GET',
      `/v3/domains/registrations/${encodeURIComponent(registrationId)}`,
    );
    return data;
  }
}
