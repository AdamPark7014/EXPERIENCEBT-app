import { Logger } from '@nestjs/common';

/**
 * DNS en GoDaddy, donde está registrado experiencebt.com.mx. Desde abril de
 * 2026 la API de DNS funciona con una sola cuenta/dominio (antes pedía 10).
 *
 *   GODADDY_API_KEY / GODADDY_API_SECRET   llave de producción (developer.godaddy.com/keys)
 *   GODADDY_DOMAIN                          zona; por omisión EVENT_ROOT_DOMAIN
 *   GODADDY_API_BASE                        por omisión https://api.godaddy.com
 *
 * Los registros se nombran relativos a la zona: `taquilla.feriapuebla`.
 */
type GdRecord = { data: string; name: string; ttl: number; type: string };

export class GoDaddyDns {
  private readonly logger = new Logger('GoDaddyDns');

  private get key() {
    return (process.env.GODADDY_API_KEY ?? '').trim();
  }
  private get secret() {
    return (process.env.GODADDY_API_SECRET ?? '').trim();
  }
  private get base() {
    return (process.env.GODADDY_API_BASE ?? 'https://api.godaddy.com').trim().replace(/\/+$/, '');
  }
  get zone() {
    return (process.env.GODADDY_DOMAIN || process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
  }

  configured(): boolean {
    return Boolean(this.key && this.secret);
  }

  /** `taquilla.feriapuebla.experiencebt.com.mx` → `taquilla.feriapuebla`. */
  relativeName(host: string): string {
    const h = host.toLowerCase().replace(/\.$/, '');
    const z = this.zone.toLowerCase();
    if (h === z) return '@';
    if (!h.endsWith(`.${z}`)) throw new Error(`${host} no pertenece a la zona ${z}`);
    return h.slice(0, -(z.length + 1));
  }

  private async call(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await fetch(`${this.base}/v1/domains/${encodeURIComponent(this.zone)}${path}`, {
      method,
      headers: {
        authorization: `sso-key ${this.key}:${this.secret}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '');
      this.logger.warn(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 200)}`);
      throw new Error(`GoDaddy: HTTP ${res.status}${res.status === 403 ? ' (la llave no tiene acceso a la API de DNS)' : ''}`);
    }
    return res;
  }

  async findA(host: string): Promise<GdRecord | null> {
    const res = await this.call('GET', `/records/A/${encodeURIComponent(this.relativeName(host))}`);
    if (res.status === 404) return null;
    const rows = (await res.json()) as GdRecord[];
    return rows[0] ?? null;
  }

  async upsertA(host: string, ip: string): Promise<'created' | 'updated' | 'unchanged'> {
    const existing = await this.findA(host);
    if (existing?.data === ip) return 'unchanged';
    await this.call('PUT', `/records/A/${encodeURIComponent(this.relativeName(host))}`, [{ data: ip, ttl: 600 }]);
    return existing ? 'updated' : 'created';
  }

  async deleteA(host: string): Promise<boolean> {
    const existing = await this.findA(host);
    if (!existing) return false;
    await this.call('DELETE', `/records/A/${encodeURIComponent(this.relativeName(host))}`);
    return true;
  }
}
