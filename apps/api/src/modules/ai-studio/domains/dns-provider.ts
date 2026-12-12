import { Logger } from '@nestjs/common';

/**
 * DNS y registro de dominios vía Cloudflare.
 *
 * Squarespace Domains no tiene API de DNS (sólo panel), así que el dominio
 * raíz se queda registrado donde esté y sólo se apuntan sus nameservers a
 * Cloudflare (plan gratis). Con eso la plataforma crea y borra los registros
 * de cada evento sin que nadie entre a ningún panel.
 *
 *   CLOUDFLARE_API_TOKEN   token con Zone.DNS:Edit (y Registrar:Edit para comprar)
 *   CLOUDFLARE_API_KEY +   o, en su lugar, la Global API Key de la cuenta con su
 *   CLOUDFLARE_EMAIL       correo (cabeceras X-Auth-Key / X-Auth-Email). El token gana.
 *   CLOUDFLARE_ZONE_ID     zona de experiencebt.com.mx
 *   CLOUDFLARE_ACCOUNT_ID  sólo para buscar/comprar dominios
 */
const CF = 'https://api.cloudflare.com/client/v4';

type CfEnvelope<T> = { success: boolean; errors?: Array<{ code: number; message: string }>; result: T };

export type DnsRecord = { id: string; type: string; name: string; content: string };

export type DomainCheck = {
  name: string;
  registrable: boolean;
  reason?: string;
  pricing?: { currency: string; registration_cost: string; renewal_cost: string };
  /** Quién la vende y qué contratos acepta quien confirma la compra (GoDaddy). */
  registrar?: 'godaddy' | 'cloudflare';
  agreements?: Array<{ agreementType: string; title?: string; url?: string }>;
};

export class CloudflareDns {
  private readonly logger = new Logger('CloudflareDns');

  private get token() {
    return (process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  }
  private get zone() {
    return (process.env.CLOUDFLARE_ZONE_ID ?? '').trim();
  }
  private get account() {
    return (process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  }

  private get globalKey() {
    return (process.env.CLOUDFLARE_API_KEY ?? '').trim();
  }
  private get email() {
    return (process.env.CLOUDFLARE_EMAIL ?? '').trim();
  }
  /** Token con permisos acotados (preferido) o Global API Key + correo. */
  private get hasAuth(): boolean {
    return Boolean(this.token || (this.globalKey && this.email));
  }
  private authHeaders(): Record<string, string> {
    if (this.token) return { authorization: `Bearer ${this.token}` };
    return { 'x-auth-email': this.email, 'x-auth-key': this.globalKey };
  }

  dnsConfigured(): boolean {
    return Boolean(this.hasAuth && this.zone);
  }
  registrarConfigured(): boolean {
    return Boolean(this.hasAuth && this.account);
  }

  private async call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: CfEnvelope<T> }> {
    const res = await fetch(`${CF}${path}`, {
      method,
      headers: { ...this.authHeaders(), 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => ({ success: false, result: null }))) as CfEnvelope<T>;
    if (!res.ok || !data.success) {
      const msg = data.errors?.map((e) => `${e.code} ${e.message}`).join('; ') || `HTTP ${res.status}`;
      this.logger.warn(`${method} ${path.replace(/\/(zones|accounts)\/[^/]+/, '/$1/…')}: ${msg}`);
      throw new Error(`Cloudflare: ${msg}`);
    }
    return { status: res.status, data };
  }

  async findA(name: string): Promise<DnsRecord | null> {
    const { data } = await this.call<DnsRecord[]>(
      'GET',
      `/zones/${this.zone}/dns_records?type=A&name=${encodeURIComponent(name)}`,
    );
    return data.result[0] ?? null;
  }

  /** Crea o corrige el registro A (sin proxy: Traefik emite el certificado). */
  async upsertA(name: string, ip: string): Promise<'created' | 'updated' | 'unchanged'> {
    const existing = await this.findA(name);
    const record = { type: 'A', name, content: ip, ttl: 300, proxied: false, comment: 'ExperienceBT · dominios automáticos' };
    if (!existing) {
      await this.call('POST', `/zones/${this.zone}/dns_records`, record);
      return 'created';
    }
    if (existing.content === ip) return 'unchanged';
    await this.call('PATCH', `/zones/${this.zone}/dns_records/${existing.id}`, record);
    return 'updated';
  }

  async deleteA(name: string): Promise<boolean> {
    const existing = await this.findA(name);
    if (!existing) return false;
    await this.call('DELETE', `/zones/${this.zone}/dns_records/${existing.id}`);
    return true;
  }

  async checkDomains(domains: string[]): Promise<DomainCheck[]> {
    const { data } = await this.call<{ domains: DomainCheck[] } | DomainCheck[]>(
      'POST',
      `/accounts/${this.account}/registrar/domain-check`,
      { domains },
    );
    const r = data.result;
    return Array.isArray(r) ? r : r.domains ?? [];
  }

  /** Compra el dominio (cobra al método de pago de la cuenta; no reembolsable). */
  async register(domain: string): Promise<{ status: number; result: unknown }> {
    const { status, data } = await this.call<unknown>(
      'POST',
      `/accounts/${this.account}/registrar/registrations`,
      { domain_name: domain },
      { prefer: 'respond-async' },
    );
    return { status, result: data.result };
  }

  async registrationStatus(domain: string): Promise<unknown> {
    const { data } = await this.call<unknown>(
      'GET',
      `/accounts/${this.account}/registrar/registrations/${encodeURIComponent(domain)}/registration-status`,
    );
    return data.result;
  }
}
