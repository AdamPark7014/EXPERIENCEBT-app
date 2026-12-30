import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PaymentGateway, Prisma, type PaymentGatewayAccount } from '@prisma/client';
import {
  CentumPayProvider,
  SERVER_GATEWAY_ACCOUNT_ID,
  centumPayCredentialsFromEnv,
  centumPayServerTestMode,
  GATEWAY_CATALOG,
  centumPayAccountAllowed,
  PLATFORM_GATEWAY,
  gatewayCatalogEntry,
  gatewayWebhookUrl,
  hasProvider,
  initDefaultProviders,
  isCredentialVaultReady,
  maskCredential,
  normalizeGatewayCredentials,
  openCredentials,
  sealCredentials,
  type GatewayAccount,
  type PaymentProviderId,
} from '@boletera/payments';
import { experienceHostRootsFromEnv } from '@boletera/shared';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../prisma/prisma.service';

initDefaultProviders();

export type GatewayScope = 'event' | 'organization' | 'platform';

export type GatewayAccountView = {
  id: string;
  scope: GatewayScope;
  provider: string;
  providerName: string;
  label: string | null;
  /** Últimos 4 caracteres de cada llave guardada; la llave nunca sale. */
  credentialHints: Record<string, string>;
  statementDescriptor: string | null;
  testMode: boolean;
  active: boolean;
  lastVerifiedAt: Date | null;
  lastVerifyError: string | null;
  webhookUrl: string | null;
  updatedAt: string;
};

export type GatewayEffective = {
  /** De dónde sale la pasarela con la que hoy se cobraría. */
  scope: GatewayScope | 'none';
  provider: string | null;
  providerName: string | null;
  /** true = la venta en línea puede cobrar ya. */
  ready: boolean;
  reason: string | null;
};

export type SaveGatewayInput = {
  provider: string;
  label?: string;
  credentials?: Record<string, unknown>;
  statementDescriptor?: string;
  testMode?: boolean;
  active?: boolean;
};

/** `account` viene cuando la venta puede cobrar; si no, `reason` dice por qué. */
export type ResolvedGateway = {
  account?: GatewayAccount;
  scope?: GatewayScope;
  reason: string;
};

/** Host fijo por donde entran los avisos de la cuenta de la plataforma. */
function platformWebhookOrigin(): string {
  const fromEnv = (process.env.PAYMENTS_WEBHOOK_ORIGIN ?? '').trim().replace(/\/$/, '');
  return fromEnv || `https://admin.${experienceHostRootsFromEnv()[0]}`;
}

/**
 * Cuenta CentumPay del servidor (/opt/secrets/centumpay.env → variables
 * CENTUMPAY_*): la de toda la plataforma. Se arma en memoria; las llaves solo
 * viven en el entorno del proceso.
 */
function serverCentumPayRow(): PaymentGatewayAccount | null {
  const creds = centumPayCredentialsFromEnv();
  if (!creds || !isCredentialVaultReady()) return null;
  const epoch = new Date(0);
  return {
    id: SERVER_GATEWAY_ACCOUNT_ID,
    organizationId: null,
    eventId: null,
    provider: 'centumpay',
    label: 'Cuenta del servidor',
    credentialsEnc: sealCredentials(creds, SERVER_GATEWAY_ACCOUNT_ID),
    credentialHints: Object.fromEntries(Object.entries(creds).map(([k, v]) => [k, maskCredential(v)])),
    statementDescriptor: null,
    testMode: centumPayServerTestMode(),
    active: true,
    lastVerifiedAt: null,
    lastVerifyError: null,
    createdAt: epoch,
    updatedAt: epoch,
    updatedBy: null,
  } as PaymentGatewayAccount;
}

const NO_GATEWAY =
  'Todavía no tiene pasarela de pagos. La venta en línea está cerrada hasta que ExperienceBT la configure.';

/** Proveedor de la pasarela → valor del enum con el que se guarda el cobro. */
export function gatewayEnumFor(providerId: string): PaymentGateway {
  switch (providerId) {
    case 'mercadopago':
      return PaymentGateway.MERCADOPAGO;
    case 'centumpay':
      return PaymentGateway.CENTUMPAY;
    case 'banorte':
      return PaymentGateway.BANORTE;
    default:
      return PaymentGateway.CASH;
  }
}

export function providerIdForGateway(gateway: PaymentGateway): PaymentProviderId {
  switch (gateway) {
    case PaymentGateway.MERCADOPAGO:
      return 'mercadopago';
    case PaymentGateway.CENTUMPAY:
      return 'centumpay';
    case PaymentGateway.CASH:
      return 'cash';
    default:
      return 'banorte';
  }
}

function providerName(id: string): string {
  if (id === PLATFORM_GATEWAY) return 'Predeterminada de la plataforma';
  return gatewayCatalogEntry(id)?.name ?? id;
}

/** Esperas antes de cada intento de registrar el aviso de CentumPay. */
const ESPERAS_AVISO_MS = [20_000, 60_000, 300_000, 900_000];
/** Agotadas las anteriores se insiste cada hora: rendirse dejaba los pagos sin aviso hasta el siguiente reinicio. */
const ESPERA_AVISO_LARGA_MS = 3_600_000;

/**
 * Pasarela por organización y por evento.
 *
 * Orden al cobrar: la del evento, si no la de la organización, y solo si la
 * organización eligió «predeterminada de la plataforma», esa. Sin elección no
 * hay cobro: nunca se usa la cuenta de otro cliente.
 */
@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);

  private avisoTimer: NodeJS.Timeout | null = null;
  private avisoFallaDesde: Date | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  catalog() {
    return {
      vaultReady: isCredentialVaultReady(),
      providers: GATEWAY_CATALOG.map((g) => ({
        ...g,
        // Solo cobra lo que tiene clase registrada, diga lo que diga el catálogo.
        status: hasProvider(g.id) ? g.status : ('pending' as const),
      })),
    };
  }

  /** Origen público de la tienda de la organización (su dominio o subdominio). */
  private async storefrontOrigin(organizationId: string): Promise<string | null> {
    const theme = await this.prisma.tenantTheme.findUnique({
      where: { organizationId },
      select: { customDomain: true, subdomain: true },
    });
    if (theme?.customDomain) return `https://${theme.customDomain}`;
    if (theme?.subdomain) return `https://${theme.subdomain}.${experienceHostRootsFromEnv()[0]}`;
    return null;
  }

  private findScope(organizationId: string | null, eventId: string | null) {
    return this.prisma.paymentGatewayAccount.findFirst({ where: { organizationId, eventId } });
  }

  private toView(
    row: PaymentGatewayAccount,
    scope: GatewayScope,
    origin: string | null,
  ): GatewayAccountView {
    const usesOwnKeys = row.provider !== PLATFORM_GATEWAY;
    return {
      id: row.id,
      scope,
      provider: row.provider,
      providerName: providerName(row.provider),
      label: row.label,
      credentialHints: (row.credentialHints as Record<string, string> | null) ?? {},
      statementDescriptor: row.statementDescriptor,
      testMode: row.testMode,
      active: row.active,
      lastVerifiedAt: row.lastVerifiedAt,
      lastVerifyError: row.lastVerifyError,
      webhookUrl:
        usesOwnKeys && origin
          ? gatewayWebhookUrl({
              id: row.id,
              provider: row.provider as PaymentProviderId,
              apiUrl: origin,
            })
          : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async assertEventInOrg(organizationId: string, eventId: string): Promise<void> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, organizationId },
      select: { id: true },
    });
    if (!event) throw new NotFoundException('Ese evento no es de esta organización');
  }

  async organizationOfEvent(eventId: string): Promise<string | null> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizationId: true },
    });
    return event?.organizationId ?? null;
  }

  /** Lo que pinta el panel: catálogo, lo guardado en cada nivel y qué cobraría hoy. */
  async view(organizationId: string, eventId?: string) {
    if (eventId) await this.assertEventInOrg(organizationId, eventId);
    const [origin, orgRow, eventRow, platformRow] = await Promise.all([
      this.storefrontOrigin(organizationId),
      this.findScope(organizationId, null),
      eventId ? this.findScope(organizationId, eventId) : Promise.resolve(null),
      this.findScope(null, null),
    ]);
    return {
      ...this.catalog(),
      storefrontOrigin: origin,
      event: eventRow ? this.toView(eventRow, 'event', origin) : null,
      organization: orgRow ? this.toView(orgRow, 'organization', origin) : null,
      platform: {
        configured: Boolean(platformRow?.active && platformRow.credentialsEnc),
        providerName: platformRow ? providerName(platformRow.provider) : null,
      },
      effective: await this.effective(organizationId, eventId),
    };
  }

  /** Cuenta predeterminada de la plataforma (solo operadores de la plataforma). */
  async platformView() {
    const row = await this.findScope(null, null);
    return { ...this.catalog(), platform: row ? this.toView(row, 'platform', null) : null };
  }

  async save(
    scope: { organizationId: string | null; eventId: string | null },
    input: SaveGatewayInput,
    actor?: string,
  ): Promise<GatewayAccountView> {
    const { organizationId, eventId } = scope;
    if (eventId && !organizationId) throw new BadRequestException('Falta la organización');
    if (organizationId && eventId) await this.assertEventInOrg(organizationId, eventId);

    const provider = String(input.provider ?? '').trim().toLowerCase();
    const isPlatformChoice = provider === PLATFORM_GATEWAY;
    if (isPlatformChoice && !organizationId) {
      throw new BadRequestException('La cuenta de la plataforma necesita un proveedor real');
    }
    if (!isPlatformChoice && !gatewayCatalogEntry(provider)) {
      throw new BadRequestException('Proveedor de pagos desconocido');
    }

    const existing = await this.findScope(organizationId, eventId);
    const id = existing?.id ?? (await this.newId());

    let credentialsEnc: string | null = null;
    let credentialHints: Record<string, string> = {};
    if (!isPlatformChoice) {
      if (!isCredentialVaultReady()) {
        throw new ServiceUnavailableException(
          'El servidor no tiene la llave maestra para guardar llaves de pasarela (PAYMENT_CREDENTIALS_KEY).',
        );
      }
      const previous =
        existing?.credentialsEnc && existing.provider === provider
          ? openCredentials(existing.credentialsEnc, existing.id)
          : {};
      const { credentials, missing } = normalizeGatewayCredentials(
        provider,
        input.credentials ?? {},
        previous,
      );
      if (missing.length > 0) {
        throw new BadRequestException(`Faltan llaves: ${missing.join(', ')}`);
      }
      credentialsEnc = sealCredentials(credentials, id);
      credentialHints = Object.fromEntries(
        Object.entries(credentials).map(([k, v]) => [k, maskCredential(v)]),
      );
    }

    const data = {
      provider,
      label: input.label?.trim() || null,
      credentialsEnc,
      credentialHints: credentialHints as Prisma.InputJsonValue,
      statementDescriptor: input.statementDescriptor?.trim().slice(0, 22) || null,
      testMode: Boolean(input.testMode),
      active: input.active ?? true,
      lastVerifiedAt: null,
      lastVerifyError: null,
      updatedBy: actor ?? null,
    };
    const row = existing
      ? await this.prisma.paymentGatewayAccount.update({ where: { id }, data })
      : await this.prisma.paymentGatewayAccount.create({
          data: { id, organizationId, eventId, ...data },
        });

    // La bitácora de auditoría dice quién cambió la pasarela, nunca las llaves.
    await this.audit.log({
      action: 'payment_gateway.saved',
      entityType: 'PaymentGatewayAccount',
      entityId: row.id,
      organizationId: organizationId ?? undefined,
      metadata: { provider, eventId, actor: actor ?? null, keys: Object.keys(credentialHints) },
    });

    const origin = organizationId ? await this.storefrontOrigin(organizationId) : null;
    const saved = provider === 'centumpay' ? await this.registerCentumPayWebhook(row, organizationId) : row;
    return this.toView(saved, eventId ? 'event' : organizationId ? 'organization' : 'platform', origin);
  }

  /**
   * CentumPay recibe la dirección de avisos por API (`set_sale_webhook`), así
   * que se registra sola al guardar. Si falla, queda anotado en la cuenta y la
   * venta no se bloquea por eso.
   */
  private async registerCentumPayWebhook(row: PaymentGatewayAccount, organizationId: string | null) {
    if (!row.credentialsEnc) return row;
    let account: GatewayAccount;
    if (organizationId) {
      if (!(await this.storefrontOrigin(organizationId))) return row;
      account = await this.toAccount(row, organizationId);
    } else {
      // Cuenta de la plataforma: CentumPay guarda UNA dirección de avisos por
      // comercio, así que se registra en el host fijo del API.
      const origin = platformWebhookOrigin();
      account = {
        id: row.id,
        provider: row.provider as PaymentProviderId,
        credentials: openCredentials(row.credentialsEnc, row.id),
        webUrl: origin,
        apiUrl: origin,
        testMode: row.testMode,
      };
    }
    let error: string | null = null;
    try {
      await new CentumPayProvider().registerWebhook(account);
    } catch (e) {
      error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      this.logger.warn(`CentumPay set_sale_webhook (${row.id}): ${error}`);
    }
    return this.prisma.paymentGatewayAccount.update({
      where: { id: row.id },
      data: { lastVerifiedAt: error ? null : new Date(), lastVerifyError: error },
    });
  }

  async remove(
    scope: { organizationId: string | null; eventId: string | null },
    actor?: string,
  ): Promise<{ removed: boolean }> {
    const existing = await this.findScope(scope.organizationId, scope.eventId);
    if (!existing) return { removed: false };
    await this.prisma.paymentGatewayAccount.delete({ where: { id: existing.id } });
    await this.audit.log({
      action: 'payment_gateway.removed',
      entityType: 'PaymentGatewayAccount',
      entityId: existing.id,
      organizationId: scope.organizationId ?? undefined,
      metadata: { provider: existing.provider, eventId: scope.eventId, actor: actor ?? null },
    });
    return { removed: true };
  }

  private async newId(): Promise<string> {
    return `pga_${randomUUID().replace(/-/g, '')}`;
  }

  /**
   * Al arrancar, si el servidor trae la cuenta CentumPay, programa el registro
   * de la dirección de avisos (una por comercio). Nest espera a este gancho
   * antes de abrir el puerto y CentumPay prueba la dirección al registrarla:
   * por eso va DESPUÉS, con la API ya atendiendo, y se reintenta si falla.
   */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test' || !serverCentumPayRow()) return;
    this.programarAviso(0);
  }

  onModuleDestroy(): void {
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
  }

  private programarAviso(intento: number): void {
    const espera = ESPERAS_AVISO_MS[intento] ?? ESPERA_AVISO_LARGA_MS;
    this.avisoTimer = setTimeout(() => {
      void this.registrarAvisoDelServidor().then((ok) => {
        if (!ok) this.programarAviso(intento + 1);
      });
    }, espera);
    this.avisoTimer.unref?.();
  }

  /** Desde cuándo CentumPay no confirma los avisos de pago; `null` si están bien o todavía no se intenta. */
  noticesFailingSince(): Date | null {
    return this.avisoFallaDesde;
  }

  /** Nunca lanza: si falla queda en el log y la conciliación sigue cubriendo. */
  async registrarAvisoDelServidor(): Promise<boolean> {
    try {
      const row = serverCentumPayRow();
      if (!row) return true;
      const origin = platformWebhookOrigin();
      await new CentumPayProvider().registerWebhook({
        id: row.id,
        provider: 'centumpay',
        credentials: openCredentials(row.credentialsEnc!, row.id),
        webUrl: origin,
        apiUrl: origin,
        testMode: row.testMode,
      });
      this.logger.log(`CentumPay del servidor: avisos registrados en ${origin}`);
      this.avisoFallaDesde = null;
      return true;
    } catch (e) {
      this.logger.warn(`CentumPay del servidor: no se pudo registrar el aviso de pago: ${e instanceof Error ? e.message : e}`);
      this.avisoFallaDesde ??= new Date();
      return false;
    }
  }

  /** Fila que aplica a la venta y de qué nivel viene. */
  private async pick(
    organizationId: string,
    eventId?: string | null,
  ): Promise<{ row: PaymentGatewayAccount; scope: GatewayScope } | null> {
    const rows = await this.prisma.paymentGatewayAccount.findMany({
      where: {
        active: true,
        OR: [
          ...(eventId ? [{ organizationId, eventId }] : []),
          { organizationId, eventId: null },
        ],
      },
    });
    const own =
      rows.find((r) => r.eventId && r.eventId === eventId) ?? rows.find((r) => !r.eventId);
    // Decisión de Adam (18-12-2026): la cuenta de la plataforma es la de todos.
    // Un cliente o evento sin pasarela propia cobra con ella; solo cobra con otra
    // cuenta quien tenga una puesta a propósito.
    const server = serverCentumPayRow();
    // La cuenta CentumPay del servidor gana sobre cualquier CentumPay guardada
    // por cliente: CentumPay manda los avisos de pago a UNA sola dirección.
    if (own && own.provider !== PLATFORM_GATEWAY && !(server && own.provider === 'centumpay')) {
      return { row: own, scope: own.eventId ? 'event' : 'organization' };
    }
    if (server) return { row: server, scope: 'platform' };
    const platform = await this.prisma.paymentGatewayAccount.findFirst({
      where: { organizationId: null, eventId: null, active: true },
    });
    return platform ? { row: platform, scope: 'platform' } : null;
  }

  async effective(organizationId: string, eventId?: string | null): Promise<GatewayEffective> {
    const picked = await this.pick(organizationId, eventId);
    if (!picked) {
      return { scope: 'none', provider: null, providerName: null, ready: false, reason: NO_GATEWAY };
    }
    const { row, scope } = picked;
    const base = { scope, provider: row.provider, providerName: providerName(row.provider) };
    if (!row.credentialsEnc) {
      return { ...base, ready: false, reason: 'La pasarela no tiene llaves guardadas.' };
    }
    if (!hasProvider(row.provider)) {
      return {
        ...base,
        ready: false,
        reason: `Las llaves de ${base.providerName} están guardadas; el cobro se activa en cuanto termine su homologación.`,
      };
    }
    if (row.provider === 'centumpay' && !centumPayAccountAllowed(row)) {
      return {
        ...base,
        ready: false,
        reason: 'CentumPay está en homologación: por ahora solo cobra con la cuenta en modo pruebas.',
      };
    }
    if (!(await this.storefrontOrigin(organizationId))) {
      return { ...base, ready: false, reason: 'La organización aún no tiene subdominio o dominio de venta.' };
    }
    return { ...base, ready: true, reason: null };
  }

  private async toAccount(row: PaymentGatewayAccount, organizationId: string): Promise<GatewayAccount> {
    const origin = await this.storefrontOrigin(organizationId);
    if (!origin) throw new BadRequestException('La organización no tiene dominio de venta');
    if (!row.credentialsEnc) throw new BadRequestException('La pasarela no tiene llaves');
    return {
      id: row.id,
      provider: row.provider as PaymentProviderId,
      credentials: openCredentials(row.credentialsEnc, row.id),
      // El comprador vuelve a SU tienda y el aviso entra por ese mismo dominio.
      webUrl: origin,
      apiUrl: origin,
      statementDescriptor: row.statementDescriptor ?? undefined,
      testMode: row.testMode,
    };
  }

  /** Cuenta con la que se cobra una venta de este evento. */
  async resolveForSale(organizationId: string, eventId?: string | null): Promise<ResolvedGateway> {
    const effective = await this.effective(organizationId, eventId);
    if (!effective.ready) return { reason: effective.reason ?? NO_GATEWAY };
    const picked = await this.pick(organizationId, eventId);
    if (!picked) return { reason: NO_GATEWAY };
    try {
      return {
        account: await this.toAccount(picked.row, organizationId),
        scope: picked.scope,
        reason: '',
      };
    } catch (error) {
      this.logger.error(
        `No se pudo abrir la pasarela ${picked.row.id}: ${error instanceof Error ? error.message : error}`,
      );
      return { reason: 'La pasarela de este evento no se pudo abrir. Avísale al organizador.' };
    }
  }

  /**
   * Cuenta por id, para avisos de pago y devoluciones: el cobro recuerda con
   * qué cuenta se hizo y la devolución sale de la misma.
   */
  async accountForOrder(accountId: string, organizationId: string): Promise<GatewayAccount | null> {
    const row =
      accountId === SERVER_GATEWAY_ACCOUNT_ID
        ? serverCentumPayRow()
        : await this.prisma.paymentGatewayAccount.findUnique({ where: { id: accountId } });
    if (!row) return null;
    // La cuenta debe ser de la organización de la orden o la de la plataforma.
    if (row.organizationId && row.organizationId !== organizationId) return null;
    return this.toAccount(row, organizationId);
  }

  /**
   * Para el aviso de pago: la cuenta dueña de la URL. `organizationId` null
   * es la cuenta de la plataforma; con valor, el aviso solo puede tocar
   * órdenes de esa organización.
   */
  async accountForWebhook(
    accountId: string,
    provider: string,
  ): Promise<{ account: GatewayAccount; organizationId: string | null } | null> {
    const row =
      accountId === SERVER_GATEWAY_ACCOUNT_ID
        ? serverCentumPayRow()
        : await this.prisma.paymentGatewayAccount.findUnique({ where: { id: accountId } });
    if (!row || row.provider !== provider || !row.credentialsEnc) return null;
    const origin =
      (row.organizationId ? await this.storefrontOrigin(row.organizationId) : null) ?? platformWebhookOrigin();
    return {
      organizationId: row.organizationId,
      account: {
        id: row.id,
        provider: row.provider as PaymentProviderId,
        credentials: openCredentials(row.credentialsEnc, row.id),
        webUrl: origin,
        apiUrl: origin,
        statementDescriptor: row.statementDescriptor ?? undefined,
        testMode: row.testMode,
      },
    };
  }
}
