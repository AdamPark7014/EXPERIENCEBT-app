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
import {
  ALL_SURFACES,
  buildTenantRoutesYaml,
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
      registrar: this.cf.registrarConfigured() ? 'cloudflare' : null,
      sweepEveryMinutes: SWEEP_MS / 60_000,
    };
  }

  // ------------------------------------------------------------------ lectura

  async get(organizationId: string) {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const surfaces = state?.surfaces?.length ? state.surfaces : ALL_SURFACES;
    const hosts = [
      ...tenantHosts(slug, ROOT(), surfaces),
      ...(org.tenantTheme?.customDomain ? [{ surface: 'custom' as const, host: org.tenantTheme.customDomain }] : []),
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
      customDomainHelp: org.tenantTheme?.customDomain
        ? `En el DNS del dominio del cliente crea un CNAME de ${org.tenantTheme.customDomain} hacia ${slug}.${ROOT()}` +
          (EDGE_IP() ? ` (o un registro A hacia ${EDGE_IP()}).` : '.')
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

  async checkDomain(domain: string) {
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

  registrationStatus(domain: string) {
    if (!this.cf.registrarConfigured()) throw new ServiceUnavailableException('Registrador no configurado.');
    return this.cf.registrationStatus(normalizeDomain(domain));
  }

  // ------------------------------------------------------------------ internos

  private async tryActivate(organizationId: string): Promise<boolean> {
    const org = await this.loadOrg(organizationId);
    const state = readState(org.settings);
    if (!state || state.status === 'removed') return false;
    const slug = org.tenantTheme?.subdomain ?? org.slug;
    const candidates = [
      ...tenantHosts(slug, ROOT(), state.surfaces),
      ...(org.tenantTheme?.customDomain ? [{ surface: 'custom' as const, host: org.tenantTheme.customDomain }] : []),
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
    const allReady = ready.length >= tenantHosts(slug, ROOT(), state.surfaces).length;
    state.status = allReady ? 'active' : 'pending_dns';
    state.activatedAt = state.activatedAt ?? new Date().toISOString();
    state.lastError = null;
    await this.saveState(org.id, org.settings, state);
    return allReady;
  }

  private async writeRoutes(slug: string, hosts: Array<{ surface: TenantSurface | 'custom'; host: string }>) {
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

/** Resuelve contra DNS públicos para no depender de la caché negativa local. */
async function resolvePublic(host: string): Promise<string[]> {
  const r = new Resolver({ timeout: 3000, tries: 1 });
  r.setServers(['1.1.1.1', '8.8.8.8']);
  try {
    return await r.resolve4(host);
  } catch {
    return [];
  }
}
