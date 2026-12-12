import { promises as fs } from 'node:fs';
import { Resolver } from 'node:dns/promises';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditService } from '../../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudflareDns, type DomainCheck } from './dns-provider';
import { GoDaddyDns } from './godaddy-dns';
import { GoDaddyRegistrar, type GdQuote } from './godaddy-registrar';
import {
  ALL_SURFACES,
  KNOWN_SURFACES,
  buildTenantRoutesYaml,
  customDomainHosts,
  routesFileName,
  tenantHosts,
  type TenantSurface,
} from './traefik-routes';

export type DomainMode = 'indefinite' | 'event_end' | 'date';

export type DomainState = {
  status: 'pending_dns' | 'active' | 'removed' | 'error';
  mode: DomainMode;
  graceDays: number;
  /** Para mode=date: fecha fija de baja (ISO). */
  until: string | null;
  surfaces: TenantSurface[];
  hosts: string[];
  dnsManaged: boolean;
  provisionedAt: string | null;
  activatedAt: string | null;
  removedAt: string | null;
  lastError: string | null;
  /** Dominio propio del evento cuyo DNS manejamos en GoDaddy (para borrarlo al dar de baja). */
  customDnsZone?: string | null;
};

const ROOT = () => (process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
const EDGE_IP = () => (process.env.EDGE_PUBLIC_IP || '').trim();
const DYNAMIC_DIR = () => (process.env.TRAEFIK_DYNAMIC_DIR || '').trim();
const SWEEP_MS = 5 * 60_000;

/** Fecha de baja según el modo: fin del último evento + gracia, fecha fija o nunca. */
export function computeExpiry(
  state: Pick<DomainState, 'mode' | 'graceDays' | 'until'>,
  events: Array<{ startsAt: Date; endsAt: Date | null }>,
): Date | null {
  if (state.mode === 'indefinite') return null;
  if (state.mode === 'date') return state.until ? new Date(state.until) : null;
  if (!events.length) return null;
  const last = Math.max(...events.map((e) => (e.endsAt ?? e.startsAt).getTime()));
  return new Date(last + Math.max(0, state.graceDays) * 86_400_000);
}

@Injectable()
export class DomainAutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DomainAutomationService.name);
  /** Registrador (compra) y DNS alterno. */
  private readonly cf = new CloudflareDns();
  private readonly godaddy = new GoDaddyDns();
  private readonly gdRegistrar = new GoDaddyRegistrar();
  /** Cotizaciones de GoDaddy vigentes (el quoteToken no sale del servidor). */
  private readonly gdQuotes = new Map<string, { at: number; quote: GdQuote; registrationId?: string | null }>();
  private timer: NodeJS.Timeout | null = null;
  /** Último resultado de domain-check por dominio, para confirmar precio antes de comprar. */
  private readonly quotes = new Map<string, { at: number; check: DomainCheck }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** DNS activo: DNS_PROVIDER=godaddy|cloudflare, o el primero configurado (GoDaddy primero). */
  private dnsProvider(): { name: 'godaddy' | 'cloudflare'; upsertA: (h: string, ip: string) => Promise<'created' | 'updated' | 'unchanged'>; deleteA: (h: string) => Promise<boolean> } | null {
    const want = (process.env.DNS_PROVIDER ?? '').trim().toLowerCase();
    const gd = this.godaddy.configured();
    const cf = this.cf.dnsConfigured();
    if ((want === 'godaddy' || (!want && gd)) && gd) {
      return { name: 'godaddy', upsertA: (h, ip) => this.godaddy.upsertA(h, ip), deleteA: (h) => this.godaddy.deleteA(h) };
    }
    if ((want === 'cloudflare' || !want) && cf) {
      return { name: 'cloudflare', upsertA: (h, ip) => this.cf.upsertA(h, ip), deleteA: (h) => this.cf.deleteA(h) };
    }
    return null;
  }

  onModuleInit() {
    if (process.env.DOMAIN_SWEEP_DISABLED === '1' || process.env.NODE_ENV === 'test') return;
    if (!DYNAMIC_DIR() && !this.dnsProvider()) return;
    this.timer = setInterval(() => void this.sweep().catch((e) => this.logger.warn(`sweep: ${e.message}`)), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  capabilities() {
    const dns = this.dnsProvider();
    return {
      root: ROOT(),
      edgeIp: EDGE_IP() || null,
      dnsProvider: dns?.name ?? null,
      /** Cómo se autentica el DNS de GoDaddy: `gateway` (Puerta IA), `pat` (token personal) o `sso-key` (llave clásica). */
      dnsMode: dns?.name === 'godaddy' ? this.godaddy.mode : null,
      routesWriter: Boolean(DYNAMIC_DIR()),
      registrar: this.gdRegistrar.configured() ? 'godaddy' : this.cf.registrarConfigured() ? 'cloudflare' : null,
      sweepEveryMinutes: SWEEP_MS / 60_000,
    };
  }

  // ------------------------------------------------------------------ lectura

  async get(organizationId: string) {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const surfaces = state?.surfaces?.length ? state.surfaces.filter((x) => KNOWN_SURFACES.includes(x)) : ALL_SURFACES;
    const hosts = [
      ...tenantHosts(slug, ROOT(), surfaces),
      ...customDomainHosts(org.tenantTheme?.customDomain, `${slug}.${ROOT()}`),
    ];
    const resolution = await Promise.all(
      hosts.map(async (h) => {
        const ips = await resolvePublic(h.host);
        return { ...h, ips, pointsHere: EDGE_IP() ? ips.includes(EDGE_IP()) : ips.length > 0 };
      }),
    );
    const expiresAt = state ? computeExpiry(state, org.events) : null;
    return {
      organization: { id: org.id, name: org.name, slug },
      state,
      expiresAt: expiresAt?.toISOString() ?? null,
      hosts: resolution,
      customDomainHelp:
        customDomainHosts(org.tenantTheme?.customDomain, `${slug}.${ROOT()}`).length && !state?.customDnsZone
          ? `En el DNS de ${org.tenantTheme!.customDomain} crea un registro A de @ y de www hacia ${EDGE_IP() || 'la IP del servidor'}. ` +
            'La venta se activa con HTTPS sola en cuanto el dominio responda.'
          : null,
      capabilities: this.capabilities(),
    };
  }

  // ------------------------------------------------------------------ alta / baja

  async provision(
    organizationId: string,
    input: { surfaces?: TenantSurface[]; mode?: DomainMode; graceDays?: number; until?: string | null },
    actorUserId?: string,
  ) {
    const org = await this.loadOrg(organizationId);
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const surfaces = (input.surfaces?.length ? input.surfaces : ALL_SURFACES).filter((s) => ALL_SURFACES.includes(s));
    const mode: DomainMode = input.mode ?? 'event_end';
    if (mode === 'date' && (!input.until || Number.isNaN(Date.parse(input.until)))) {
      throw new BadRequestException('Para dar de baja en una fecha, indica la fecha.');
    }
    const dns = this.dnsProvider();
    if (!dns && !DYNAMIC_DIR()) {
      throw new ServiceUnavailableException(
        'Faltan las llaves de DNS (GODADDY_API_KEY/SECRET o CLOUDFLARE_*) y TRAEFIK_DYNAMIC_DIR en el servidor.',
      );
    }
    const hosts = tenantHosts(slug, ROOT(), surfaces);
    const notes: string[] = [];

    if (dns) {
      if (!EDGE_IP()) throw new ServiceUnavailableException('Falta EDGE_PUBLIC_IP (IP del servidor) en el entorno.');
      // Hosts de un alta anterior que ya no se usan (taquilla./manager./admin./acceso. por cliente): se borran.
      const previous = readState(org.settings);
      const keep = new Set(hosts.map((h) => h.host));
      for (const old of previous?.dnsManaged ? previous.hosts ?? [] : []) {
        if (keep.has(old)) continue;
        try {
          if (await dns.deleteA(old)) notes.push(`${old}: registro anterior borrado`);
        } catch (err) {
          notes.push(`${old}: no se pudo borrar (${err instanceof Error ? err.message : String(err)})`);
        }
      }
      for (const h of hosts) {
        const r = await dns.upsertA(h.host, EDGE_IP());
        notes.push(`${h.host}: ${r === 'created' ? 'registro creado' : r === 'updated' ? 'registro corregido' : 'ya existía'}`);
      }
    } else {
      notes.push('Sin proveedor DNS: crea los registros A a mano; las rutas se activan solas cuando resuelvan.');
    }

    const state: DomainState = {
      status: 'pending_dns',
      mode,
      graceDays: Math.max(0, Math.min(365, Math.round(input.graceDays ?? 3))),
      until: mode === 'date' ? new Date(input.until!).toISOString() : null,
      surfaces,
      hosts: hosts.map((h) => h.host),
      dnsManaged: Boolean(dns),
      provisionedAt: new Date().toISOString(),
      activatedAt: null,
      removedAt: null,
      lastError: null,
    };
    await this.saveState(org.id, org.settings, state);
    await this.audit.log({
      action: 'domains.provision',
      entityType: 'Organization',
      entityId: org.id,
      organizationId: org.id,
      userId: actorUserId,
      metadata: { hosts: state.hosts, mode, graceDays: state.graceDays, until: state.until },
    });
    const activated = await this.tryActivate(org.id);
    return { ...(await this.get(org.id)), notes, activated };
  }

  /** Cambia sólo la vigencia (indefinido, fin de evento o fecha). */
  async setLifecycle(organizationId: string, input: { mode: DomainMode; graceDays?: number; until?: string | null }) {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    if (!state) throw new BadRequestException('Este cliente aún no tiene dominios automáticos.');
    if (input.mode === 'date' && (!input.until || Number.isNaN(Date.parse(input.until)))) {
      throw new BadRequestException('Indica la fecha de baja.');
    }
    state.mode = input.mode;
    if (input.graceDays != null) state.graceDays = Math.max(0, Math.min(365, Math.round(input.graceDays)));
    state.until = input.mode === 'date' ? new Date(input.until!).toISOString() : null;
    await this.saveState(org.id, org.settings, state);
    return this.get(org.id);
  }

  async remove(organizationId: string, actorUserId?: string, reason = 'manual') {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    if (!state) throw new BadRequestException('Este cliente no tiene dominios automáticos.');
    const slug = org.tenantTheme?.subdomain ?? org.slug;

    // Primero la ruta (deja de pedir certificados), luego el DNS.
    await this.deleteRoutes(slug);
    const removed: string[] = [];
    const dns = this.dnsProvider();
    if (state.dnsManaged && dns) {
      for (const host of state.hosts) {
        try {
          if (await dns.deleteA(host)) removed.push(host);
        } catch (e) {
          state.lastError = (e as Error).message;
        }
      }
    }
    if (state.customDnsZone && this.godaddy.configured()) {
      for (const h of customDomainHosts(org.tenantTheme?.customDomain, `${slug}.${ROOT()}`)) {
        try {
          if (await this.godaddy.deleteA(h.host, state.customDnsZone)) removed.push(h.host);
        } catch (e) {
          state.lastError = (e as Error).message;
        }
      }
    }
    state.status = 'removed';
    state.removedAt = new Date().toISOString();
    await this.saveState(org.id, org.settings, state);
    await this.audit.log({
      action: 'domains.remove',
      entityType: 'Organization',
      entityId: org.id,
      organizationId: org.id,
      userId: actorUserId,
      metadata: { hosts: state.hosts, removedDns: removed, reason },
    });
    return this.get(org.id);
  }

  // ------------------------------------------------------------------ barrido

  /** Activa los pendientes cuyo DNS ya resuelve y da de baja los vencidos. */
  async sweep(now = new Date()) {
    const orgs = await this.prisma.organization.findMany({
      where: { settings: { path: ['domains', 'status'], not: 'removed' } as Prisma.JsonNullableFilter },
      select: {
        id: true,
        settings: true,
        events: { select: { startsAt: true, endsAt: true }, where: { status: { not: 'CANCELLED' } } },
      },
    });
    const report = { activated: [] as string[], expired: [] as string[] };
    for (const org of orgs) {
      const state = readState(org.settings);
      if (!state || state.status === 'removed') continue;
      const exp = computeExpiry(state, org.events);
      if (exp && exp <= now) {
        await this.remove(org.id, undefined, 'expired');
        report.expired.push(org.id);
        continue;
      }
      if (state.status === 'pending_dns' || state.status === 'error') {
        if (await this.tryActivate(org.id)) report.activated.push(org.id);
      }
    }
    return report;
  }

  // ------------------------------------------------------------------ compra de dominios

  async checkDomain(domain: string): Promise<DomainCheck> {
    if (this.gdRegistrar.configured()) {
      const name = normalizeDomain(domain);
      if (!(await this.gdRegistrar.available(name))) {
        return { name, registrable: false, reason: 'Ya está registrado por alguien más.', registrar: 'godaddy' };
      }
      const quote = await this.gdRegistrar.quote(name);
      this.gdQuotes.set(name, { at: Date.now(), quote });
      return {
        name,
        registrable: true,
        registrar: 'godaddy',
        pricing: { currency: quote.currency, registration_cost: quote.price, renewal_cost: quote.price },
        agreements: quote.agreements,
      };
    }
    if (!this.cf.registrarConfigured()) {
      throw new ServiceUnavailableException('Falta CLOUDFLARE_ACCOUNT_ID para buscar y comprar dominios.');
    }
    const name = normalizeDomain(domain);
    const [check] = await this.cf.checkDomains([name]);
    if (!check) throw new BadRequestException('Cloudflare no devolvió resultado para ese dominio.');
    this.quotes.set(name, { at: Date.now(), check });
    return check;
  }

  /**
   * Compra un dominio. Exige repetir el precio que se mostró (`confirmPrice`):
   * se vuelve a cotizar justo antes y si no coincide no se compra.
   */
  async registerDomain(domain: string, confirmPrice: string, actorUserId?: string) {
    const name = normalizeDomain(domain);
    if (this.gdRegistrar.configured()) {
      const held = this.gdQuotes.get(name);
      const expired =
        !held ||
        (held.quote.expiresAt ? Date.parse(held.quote.expiresAt) - 30_000 < Date.now() : Date.now() - held.at > 10 * 60_000);
      if (expired) {
        throw new BadRequestException('La cotización venció. Vuelve a buscar el dominio y confirma el precio nuevo.');
      }
      if (String(confirmPrice).trim() !== held.quote.price) {
        throw new BadRequestException(
          `El precio no coincide con la cotización: ${held.quote.price} ${held.quote.currency}. Confírmalo de nuevo.`,
        );
      }
      // La confirmación en el panel (con los contratos a la vista) es el consentimiento.
      const res = await this.gdRegistrar.register(held.quote, new Date());
      held.registrationId = res.registrationId;
      await this.audit.log({
        action: 'domains.register',
        entityType: 'Domain',
        entityId: name,
        userId: actorUserId,
        metadata: {
          registrar: 'godaddy',
          price: held.quote.price,
          currency: held.quote.currency,
          registrationId: res.registrationId,
          agreements: held.quote.agreements.map((a) => a.agreementType),
        },
      });
      return {
        domain: name,
        price: held.quote.price,
        currency: held.quote.currency,
        accepted: 'in_progress',
        registrationId: res.registrationId,
      };
    }
    const fresh = await this.checkDomain(name);
    if (!fresh.registrable) throw new BadRequestException(`No se puede registrar: ${fresh.reason ?? 'no disponible'}.`);
    const price = fresh.pricing?.registration_cost;
    if (!price || String(confirmPrice).trim() !== String(price)) {
      throw new BadRequestException(
        `El precio cambió o no se confirmó: hoy cuesta ${price ?? '?'} ${fresh.pricing?.currency ?? ''}. Confírmalo de nuevo.`,
      );
    }
    const res = await this.cf.register(name);
    await this.audit.log({
      action: 'domains.register',
      entityType: 'Domain',
      entityId: name,
      userId: actorUserId,
      metadata: { price, currency: fresh.pricing?.currency, httpStatus: res.status },
    });
    return { domain: name, price, currency: fresh.pricing?.currency, accepted: res.status === 201 ? 'completed' : 'in_progress', result: res.result };
  }

  async registrationStatus(domain: string) {
    const name = normalizeDomain(domain);
    const held = this.gdQuotes.get(name);
    if (this.gdRegistrar.configured() && held?.registrationId) {
      return this.gdRegistrar.registrationStatus(held.registrationId);
    }
    if (!this.cf.registrarConfigured()) throw new ServiceUnavailableException('Registrador no configurado.');
    return this.cf.registrationStatus(normalizeDomain(domain));
  }

  // ------------------------------------------------------------------ dominio propio

  /**
   * Pone un dominio propio para la venta de boletos (p. ej. `feriadepuebla.mx`).
   * Si el dominio está en nuestra cuenta de GoDaddy (lo compramos desde el panel o nos lo
   * pasaron), crea solo sus registros A (@ y www); si no, devuelve qué poner en su DNS.
   * La ruta HTTPS se escribe sola cuando el dominio ya responde al servidor.
   */
  async setCustomDomain(organizationId: string, domain: string | null, actorUserId?: string) {
    const org = await this.loadOrg(organizationId);
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const storefront = `${slug}.${ROOT()}`;
    const name = domain ? normalizeDomain(domain).replace(/^www\./, '') : null;
    if (name && (name === ROOT() || name.endsWith(`.${ROOT()}`))) {
      throw new BadRequestException(`Para ${ROOT()} usa el subdominio del evento, no un dominio propio.`);
    }
    if (name) {
      const clash = await this.prisma.tenantTheme.findFirst({
        where: { customDomain: name, organizationId: { not: org.id } },
        select: { organizationId: true },
      });
      if (clash) throw new BadRequestException('Ese dominio ya lo usa otro evento.');
    }

    let state = readState(org.settings);
    const notes: string[] = [];
    // Quitar el DNS del dominio anterior si era nuestro.
    if (state?.customDnsZone && this.godaddy.configured()) {
      for (const h of customDomainHosts(org.tenantTheme?.customDomain, storefront)) {
        if (h.host.endsWith(name ?? '\u0000')) continue;
        await this.godaddy.deleteA(h.host, state.customDnsZone).catch(() => false);
      }
    }
    await this.prisma.tenantTheme.update({
      where: { organizationId: org.id },
      data: { customDomain: name ?? storefront },
    });

    if (!state) {
      // Sin alta previa: se da de alta la venta en el subdominio y luego el dominio.
      await this.provision(org.id, { surfaces: ['storefront'] }, actorUserId).catch((e: Error) => {
        notes.push(`El subdominio no se pudo dar de alta: ${e.message}`);
      });
      state = readState((await this.loadOrg(org.id)).settings);
    }

    let zone: string | null = null;
    if (name && this.godaddy.configured() && EDGE_IP() && (await this.godaddy.managesDomain(name))) {
      zone = name;
      for (const h of customDomainHosts(name, storefront)) {
        const r = await this.godaddy.upsertA(h.host, EDGE_IP(), zone);
        notes.push(`${h.host}: ${r === 'created' ? 'registro creado' : r === 'updated' ? 'registro corregido' : 'ya existía'}`);
      }
    } else if (name) {
      notes.push(
        `${name} no está en nuestra cuenta de GoDaddy: en su DNS crea un registro A de @ y de www hacia ${EDGE_IP() || 'la IP del servidor'}.`,
      );
    }
    if (state) {
      state.customDnsZone = zone;
      await this.saveState(org.id, (await this.loadOrg(org.id)).settings, state);
    }
    await this.audit.log({
      action: 'domains.custom',
      entityType: 'Organization',
      entityId: org.id,
      organizationId: org.id,
      userId: actorUserId,
      metadata: { domain: name, dnsManaged: Boolean(zone) },
    });
    const activated = await this.tryActivate(org.id);
    return { ...(await this.get(org.id)), notes, activated };
  }

  // ------------------------------------------------------------------ internos

  private async tryActivate(organizationId: string): Promise<boolean> {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    if (!state || state.status === 'removed') return false;
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const candidates = [
      ...tenantHosts(slug, ROOT(), state.surfaces),
      ...customDomainHosts(org.tenantTheme?.customDomain, `${slug}.${ROOT()}`),
    ];
    const ready: typeof candidates = [];
    for (const h of candidates) {
      const ips = await resolvePublic(h.host);
      if (ips.length && (!EDGE_IP() || ips.includes(EDGE_IP()))) ready.push(h);
    }
    if (!ready.length) return false;
    try {
      await this.writeRoutes(slug, ready);
    } catch (e) {
      state.status = 'error';
      state.lastError = (e as Error).message;
      await this.saveState(org.id, org.settings, state);
      return false;
    }
    // Incluye el dominio propio: mientras no responda, el barrido lo sigue intentando.
    const allReady = ready.length >= candidates.length;
    state.status = allReady ? 'active' : 'pending_dns';
    state.activatedAt = state.activatedAt ?? new Date().toISOString();
    state.lastError = null;
    await this.saveState(org.id, org.settings, state);
    return allReady;
  }

  private async writeRoutes(slug: string, hosts: Array<{ surface: TenantSurface | 'custom' | 'custom-www'; host: string }>) {
    const dir = DYNAMIC_DIR();
    if (!dir) return;
    const file = path.join(dir, routesFileName(slug));
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, buildTenantRoutesYaml(slug, hosts), 'utf8');
    await fs.rename(tmp, file);
  }

  private async deleteRoutes(slug: string) {
    const dir = DYNAMIC_DIR();
    if (!dir) return;
    await fs.rm(path.join(dir, routesFileName(slug)), { force: true });
  }

  private async loadOrg(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        settings: true,
        tenantTheme: { select: { subdomain: true, customDomain: true } },
        events: { select: { startsAt: true, endsAt: true }, where: { status: { not: 'CANCELLED' } } },
      },
    });
    if (!org) throw new NotFoundException('Cliente no encontrado');
    return org;
  }

  private async saveState(orgId: string, settings: Prisma.JsonValue | null, state: DomainState) {
    const base = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: { ...(base as Record<string, unknown>), domains: state } as Prisma.InputJsonValue },
    });
  }
}

export function readState(settings: Prisma.JsonValue | null | undefined): DomainState | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null;
  const d = (settings as Record<string, unknown>).domains;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  return d as unknown as DomainState;
}

export function normalizeDomain(raw: string): string {
  const d = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d)) {
    throw new BadRequestException('Dominio inválido.');
  }
  return d;
}

/**
 * IPs con las que responde el host, preguntando primero a los servidores de
 * nombres autoritativos de su zona y después a 1.1.1.1/8.8.8.8.
 *
 * Por qué: al dar de alta un subdominio se pregunta enseguida si ya resuelve. El
 * «no existe» de esa primera consulta queda en la caché de los resolvedores
 * públicos hasta 10 min (TTL negativo del SOA de GoDaddy) y cada barrido lo
 * volvía a renovar: acceso.feriapuebla tardó más de 25 min en activarse el
 * 12-12-2026. Los autoritativos no tienen caché: en cuanto GoDaddy publica el
 * registro, la ruta se activa (y Let's Encrypt también valida contra ellos).
 */
async function resolvePublic(host: string): Promise<string[]> {
  const auth = await authoritativeServers(host);
  if (auth.length) {
    const r = new Resolver({ timeout: 3000, tries: 1 });
    r.setServers(auth);
    try {
      const ips = await r.resolve4(host);
      if (ips.length) return ips;
    } catch {
      /* sin respuesta autoritativa: se intenta con los públicos */
    }
  }
  for (const server of ['1.1.1.1', '8.8.8.8']) {
    const r = new Resolver({ timeout: 3000, tries: 1 });
    r.setServers([server]);
    try {
      const ips = await r.resolve4(host);
      if (ips.length) return ips;
    } catch {
      /* siguiente */
    }
  }
  return [];
}

const nsCache = new Map<string, { at: number; ips: string[] }>();

/** IPs de los NS de la zona del host (se sube etiqueta por etiqueta hasta hallar NS). */
async function authoritativeServers(host: string): Promise<string[]> {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  const pub = new Resolver({ timeout: 3000, tries: 1 });
  pub.setServers(['1.1.1.1', '8.8.8.8']);
  for (let i = 1; i < labels.length - 1; i++) {
    const zone = labels.slice(i).join('.');
    const hit = nsCache.get(zone);
    if (hit && Date.now() - hit.at < 3_600_000) return hit.ips;
    try {
      const names = await pub.resolveNs(zone);
      const ips = (await Promise.all(names.map((n) => pub.resolve4(n).catch(() => [] as string[])))).flat();
      if (ips.length) {
        nsCache.set(zone, { at: Date.now(), ips });
        return ips;
      }
    } catch {
      /* esta etiqueta no es zona: se sube una */
    }
  }
  return [];
}
