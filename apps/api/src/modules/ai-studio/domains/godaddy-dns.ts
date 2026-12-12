import { Logger } from '@nestjs/common';

/**
 * DNS en GoDaddy, donde está registrado experiencebt.com.mx.
 *
 * Tres formas de autenticar (se elige sola, en este orden):
 *   - Puerta universal (`mode: 'gateway'`): GODADDY_GATEWAY_TOKEN = token `pia_…` del proyecto en la Puerta IA
 *     (repo PUERTA-IA-app, `/godaddy/*`). Manda `Authorization: Bearer <token pia_>` a la puerta; la credencial de
 *     GoDaddy vive solo en ella y aquí no hace falta. GODADDY_API_BASE por omisión `http://puerta-ia:8080/godaddy`.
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
 *   GODADDY_API_BASE   por omisión https://api.godaddy.com (con GODADDY_GATEWAY_TOKEN, la puerta del servidor)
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
  /** Token `pia_…` del proyecto en la Puerta IA: activa el modo puerta. */
  private get gatewayToken() {
    return (process.env.GODADDY_GATEWAY_TOKEN ?? '').trim();
  }
  private get base() {
    const explicit = (process.env.GODADDY_API_BASE ?? '').trim();
    if (explicit) return explicit.replace(/\/+$/, '');
    return this.gatewayToken ? 'http://puerta-ia:8080/godaddy' : 'https://api.godaddy.com';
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

  get mode(): 'gateway' | 'pat' | 'sso-key' | null {
    if (this.gatewayToken) return 'gateway';
    if (this.pat) return 'pat';
    if (this.key && this.secret) return 'sso-key';
    return null;
  }

  configured(): boolean {
    return this.mode !== null;
  }

  /** `taquilla.feriapuebla.experiencebt.com.mx` → `taquilla.feriapuebla`. */
  relativeName(host: string, zone = this.zone): string {
    const h = host.toLowerCase().replace(/\.$/, '');
    const z = zone.toLowerCase();
    if (h === z) return '@';
    if (!h.endsWith(`.${z}`)) throw new Error(`${host} no pertenece a la zona ${z}`);
    return h.slice(0, -(z.length + 1));
  }

  private authorization(): string {
    if (this.mode === 'gateway') return `Bearer ${this.gatewayToken}`;
    return this.mode === 'pat' ? `Bearer ${this.pat}` : `sso-key ${this.key}:${this.secret}`;
  }

  private async call(method: string, url: string, body?: unknown): Promise<Response> {
    // Un token `pia_` jamás debe viajar a GoDaddy: en modo puerta la base tiene que ser la puerta.
    if (this.mode === 'gateway' && /godaddy\.com$/i.test(new URL(this.base).hostname)) {
      throw new Error('GODADDY_API_BASE apunta a GoDaddy pero hay GODADDY_GATEWAY_TOKEN: en modo puerta debe apuntar a la puerta (…/godaddy)');
    }
    const res = await fetch(url, {
      method,
      headers: { authorization: this.authorization(), 'content-type': 'application/json', accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    // Solo una lectura puede decir «no existe». Un PUT o DELETE con 404 es una falla (p. ej. una puerta sin el módulo),
    // no un éxito en silencio.
    const missingIsOk = method === 'GET' && res.status === 404;
    if (this.mode === 'gateway' && res.status === 404 && (await res.clone().text().catch(() => '')).includes('not_found_error')) {
      throw new Error('GoDaddy: la puerta de este servidor no tiene el módulo /godaddy (versión anterior a 1.2); actualízala');
    }
    if (!res.ok && !missingIsOk) {
      const text = await res.text().catch(() => '');
      const path = url.replace(this.base, '');
      this.logger.warn(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 200)}`);
      // La puerta firma sus rechazos con x-puerta-rechazo y `origen: "puerta-ia"`; un 403 de GoDaddy no lleva esa cabecera.
      const rechazo = res.headers.get('x-puerta-rechazo');
      if (rechazo) {
        let detail = '';
        try {
          detail = String((JSON.parse(text) as { message?: unknown }).message ?? '').slice(0, 200);
        } catch {
          // cuerpo que no es JSON: basta el código
        }
        throw new Error(`GoDaddy: la puerta rechazó la llamada (${rechazo}, HTTP ${res.status})${detail ? `: ${detail}` : ''}`);
      }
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

  private v1(path: string, zone = this.zone) {
    return `${this.base}/v1/domains/${encodeURIComponent(zone)}${path}`;
  }

  /**
   * ¿El dominio está en esta cuenta de GoDaddy? (comprado por nosotros o pasado a la cuenta).
   * Entonces su DNS se maneja solo, igual que los subdominios.
   */
  async managesDomain(domain: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.base}/v1/domains/${encodeURIComponent(domain)}`, {
        headers: {
          authorization: this.mode === 'pat' ? `Bearer ${this.pat}` : `sso-key ${this.key}:${this.secret}`,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(15_000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async findA(host: string, zone = this.zone): Promise<GdRecord | null> {
    const name = this.relativeName(host, zone);
    const res = await this.call('GET', this.v1(`/records/A/${encodeURIComponent(name)}`, zone));
    if (res.status === 404) return null;
    const rows = (await res.json()) as GdRecord[];
    return Array.isArray(rows) ? (rows[0] ?? null) : null;
  }

  async upsertA(host: string, ip: string, zone = this.zone): Promise<'created' | 'updated' | 'unchanged'> {
    const name = this.relativeName(host, zone);
    const existing = await this.findA(host, zone);
    if (existing?.data === ip) return 'unchanged';
    await this.call('PUT', this.v1(`/records/A/${encodeURIComponent(name)}`, zone), [{ data: ip, ttl: 600 }]);
    return existing ? 'updated' : 'created';
  }

  async deleteA(host: string, zone = this.zone): Promise<boolean> {
    const name = this.relativeName(host, zone);
    const existing = await this.findA(host, zone);
    if (!existing) return false;
    await this.call('DELETE', this.v1(`/records/A/${encodeURIComponent(name)}`, zone));
    return true;
  }
}
