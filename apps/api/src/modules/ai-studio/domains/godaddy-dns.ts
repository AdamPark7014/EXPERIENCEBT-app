import { Logger } from '@nestjs/common';

/**
 * DNS en GoDaddy, donde está registrado experiencebt.com.mx.
 *
 * Dos formas de autenticar (se elige sola):
 *   - Personal Access Token (`gd_pat_…`): `Authorization: Bearer`. Va en GODADDY_PAT, o en
 *     GODADDY_API_KEY sin secret.
 *   - Llave clásica: GODADDY_API_KEY + GODADDY_API_SECRET → `sso-key`.
 *
 * Las dos usan la API v1 de registros (`/v1/domains/{zone}/records/A/{name}`). Probado el 12-12-2026
 * con el token de producción: v1 responde 200 con Bearer. v3 también responde, pero con
 * `{ items, links[] }` y `recordId`; v1 tiene semántica conocida (PUT reemplaza, DELETE borra por
 * nombre), así que no se usa v3.
 *
 *   GODADDY_DOMAIN     zona; por omisión EVENT_ROOT_DOMAIN
 *   GODADDY_API_BASE   por omisión https://api.godaddy.com (o la puerta universal del servidor)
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

  /** Token personal (Bearer). */
  private get pat() {
    const explicit = (process.env.GODADDY_PAT ?? '').trim();
    if (explicit) return explicit;
    return this.key && !this.secret ? this.key : '';
  }

  get mode(): 'pat' | 'sso-key' | null {
    if (this.pat) return 'pat';
    if (this.key && this.secret) return 'sso-key';
    return null;
  }

  configured(): boolean {
    return this.mode !== null;
  }

  /** `taquilla.feriapuebla.experiencebt.com.mx` → `taquilla.feriapuebla`. */
  relativeName(host: string): string {
    const h = host.toLowerCase().replace(/\.$/, '');
    const z = this.zone.toLowerCase();
    if (h === z) return '@';
    if (!h.endsWith(`.${z}`)) throw new Error(`${host} no pertenece a la zona ${z}`);
    return h.slice(0, -(z.length + 1));
  }

  private async call(method: string, url: string, body?: unknown): Promise<Response> {
    const authorization = this.mode === 'pat' ? `Bearer ${this.pat}` : `sso-key ${this.key}:${this.secret}`;
    const res = await fetch(url, {
      method,
      headers: { authorization, 'content-type': 'application/json', accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '');
      const path = url.replace(this.base, '');
      this.logger.warn(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 200)}`);
      const hint =
        res.status === 401
          ? ' (token inválido o vencido)'
          : res.status === 403
            ? ' (el token no tiene permiso de DNS sobre este dominio)'
            : '';
      throw new Error(`GoDaddy: HTTP ${res.status}${hint}`);
    }
    return res;
  }

  private v1(path: string) {
    return `${this.base}/v1/domains/${encodeURIComponent(this.zone)}${path}`;
  }

  async findA(host: string): Promise<GdRecord | null> {
    const name = this.relativeName(host);
    const res = await this.call('GET', this.v1(`/records/A/${encodeURIComponent(name)}`));
    if (res.status === 404) return null;
    const rows = (await res.json()) as GdRecord[];
    return Array.isArray(rows) ? (rows[0] ?? null) : null;
  }

  async upsertA(host: string, ip: string): Promise<'created' | 'updated' | 'unchanged'> {
    const name = this.relativeName(host);
    const existing = await this.findA(host);
    if (existing?.data === ip) return 'unchanged';
    await this.call('PUT', this.v1(`/records/A/${encodeURIComponent(name)}`), [{ data: ip, ttl: 600 }]);
    return existing ? 'updated' : 'created';
  }

  async deleteA(host: string): Promise<boolean> {
    const name = this.relativeName(host);
    const existing = await this.findA(host);
    if (!existing) return false;
    await this.call('DELETE', this.v1(`/records/A/${encodeURIComponent(name)}`));
    return true;
  }
}
