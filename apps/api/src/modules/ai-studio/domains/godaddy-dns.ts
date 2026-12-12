import { Logger } from '@nestjs/common';

/**
 * DNS en GoDaddy, donde está registrado experiencebt.com.mx.
 *
 * Dos formas de autenticar (se elige sola):
 *   - Personal Access Token (`gd_pat_…`): `Authorization: Bearer`, API Domains v3
 *     (`/v3/domains/zones/{zone}/dns-records`). Va en GODADDY_PAT, o en GODADDY_API_KEY sin secret.
 *   - Llave clásica: GODADDY_API_KEY + GODADDY_API_SECRET → `sso-key`, API v1.
 *
 *   GODADDY_DOMAIN     zona; por omisión EVENT_ROOT_DOMAIN
 *   GODADDY_API_BASE   por omisión https://api.godaddy.com (o la puerta universal del servidor)
 *
 * Los registros se nombran relativos a la zona: `taquilla.feriapuebla`.
 */
type GdRecord = { id?: string; data: string; name: string; ttl: number; type: string };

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

  /** Token personal (v3, Bearer). */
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
  private v3(path = '') {
    return `${this.base}/v3/domains/zones/${encodeURIComponent(this.zone)}/dns-records${path}`;
  }

  /** v3 devuelve `{ records: [...] }` o un arreglo, con paginación opcional. */
  private async listV3A(name: string): Promise<GdRecord[]> {
    const out: GdRecord[] = [];
    let url: string | null = `${this.v3()}?type=A&name=${encodeURIComponent(name)}`;
    for (let page = 0; url && page < 20; page++) {
      const res = await this.call('GET', url);
      if (res.status === 404) break;
      const json = (await res.json()) as unknown;
      const rows = (Array.isArray(json) ? json : ((json as { records?: GdRecord[]; items?: GdRecord[] }).records ?? (json as { items?: GdRecord[] }).items ?? [])) as GdRecord[];
      out.push(...rows);
      const next = !Array.isArray(json) ? (json as { links?: { next?: string }; next?: string }).links?.next ?? (json as { next?: string }).next : undefined;
      url = next ? (next.startsWith('http') ? next : `${this.base}${next}`) : null;
    }
    const zoneSuffix = `.${this.zone.toLowerCase()}`;
    const norm = (n: string) => {
      const h = n.toLowerCase().replace(/\.$/, '');
      return h.endsWith(zoneSuffix) ? h.slice(0, -zoneSuffix.length) : h;
    };
    return out.filter((r) => r.type?.toUpperCase() === 'A' && norm(r.name) === name);
  }

  async findA(host: string): Promise<GdRecord | null> {
    const name = this.relativeName(host);
    if (this.mode === 'pat') return (await this.listV3A(name))[0] ?? null;
    const res = await this.call('GET', this.v1(`/records/A/${encodeURIComponent(name)}`));
    if (res.status === 404) return null;
    const rows = (await res.json()) as GdRecord[];
    return rows[0] ?? null;
  }

  async upsertA(host: string, ip: string): Promise<'created' | 'updated' | 'unchanged'> {
    const name = this.relativeName(host);
    const existing = await this.findA(host);
    if (existing?.data === ip) return 'unchanged';
    if (this.mode === 'pat') {
      const record = { name, type: 'A', data: ip, ttl: 600 };
      if (existing?.id) await this.call('PUT', this.v3(`/${encodeURIComponent(existing.id)}`), record);
      else await this.call('POST', this.v3(), record);
    } else {
      await this.call('PUT', this.v1(`/records/A/${encodeURIComponent(name)}`), [{ data: ip, ttl: 600 }]);
    }
    return existing ? 'updated' : 'created';
  }

  async deleteA(host: string): Promise<boolean> {
    const name = this.relativeName(host);
    if (this.mode === 'pat') {
      const rows = await this.listV3A(name);
      for (const r of rows) if (r.id) await this.call('DELETE', this.v3(`/${encodeURIComponent(r.id)}`));
      return rows.length > 0;
    }
    const existing = await this.findA(host);
    if (!existing) return false;
    await this.call('DELETE', this.v1(`/records/A/${encodeURIComponent(name)}`));
    return true;
  }
}
