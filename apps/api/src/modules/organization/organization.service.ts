import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenantScopeService } from '../tenant/tenant-scope.service';
import type {
  AuditQueryDto,
  InviteTeamMemberDto,
  TeamQueryDto,
  UpdateOrganizationDto,
  UpdateTeamMemberDto,
} from './dto/organization.dto';
import { isTeamRole, rankOf, TEAM_ROLES } from './team-roles';

const BCRYPT_ROUNDS = 12;

const ORG_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  type: true,
  website: true,
  logoUrl: true,
  bannerUrl: true,
  email: true,
  phone: true,
  country: true,
  timezone: true,
  currency: true,
  city: true,
  state: true,
  verified: true,
  verifiedAt: true,
  commissionRate: true,
  feesInclusive: true,
  allowResale: true,
  resaleCommission: true,
  createdAt: true,
  updatedAt: true,
  tenantTheme: {
    select: {
      id: true,
      organizationId: true,
      primaryColor: true,
      secondaryColor: true,
      accentColor: true,
      logoUrl: true,
      faviconUrl: true,
      wordmarkLogoUrl: true,
      displayName: true,
      wordmark: true,
      supportEmail: true,
      panelTitle: true,
      boxofficeTitle: true,
      adminSubtitle: true,
      boxofficeSubtitle: true,
      description: true,
      emailPlaceholder: true,
      footerTemplate: true,
      dataBrand: true,
      themeColor: true,
      printHeader: true,
      printTagline: true,
      featureFlags: true,
      subdomain: true,
      customDomain: true,
    },
  },
  _count: { select: { events: true, venues: true, users: true, orders: true } },
} satisfies Prisma.OrganizationSelect;

const TEAM_MEMBER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  active: true,
  lastLogin: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const AUDIT_SELECT = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  userId: true,
  ipAddress: true,
  metadata: true,
  createdAt: true,
} satisfies Prisma.AuditEventSelect;

type OrgRow = Prisma.OrganizationGetPayload<{ select: typeof ORG_SELECT }>;

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: TenantScopeService,
  ) {}

  async getOrganization(requestedOrgId: string) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: ORG_SELECT,
    });
    if (!organization) throw new NotFoundException('No encontramos esa organización.');
    return organization;
  }

  async updateOrganization(requestedOrgId: string, data: UpdateOrganizationDto) {
    const organizationId = this.scope.resolve(requestedOrgId);
    await this.requireOrganization(organizationId);

    if (
      !this.scope.isPrivileged() &&
      (data.commissionRate !== undefined || data.feesInclusive !== undefined)
    ) {
      throw new ForbiddenException(
        'commissionRate and feesInclusive can only be changed by platform operators',
      );
    }

    const patch: Prisma.OrganizationUpdateInput = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.description !== undefined) patch.description = data.description;
    if (data.website !== undefined) patch.website = data.website;
    if (data.email !== undefined) patch.email = data.email;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.allowResale !== undefined) patch.allowResale = data.allowResale;
    if (data.commissionRate !== undefined) patch.commissionRate = data.commissionRate;
    if (data.feesInclusive !== undefined) patch.feesInclusive = data.feesInclusive;

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('No hay nada que cambiar.');
    }

    const organization = await this.prisma.organization.update({
      where: { id: organizationId },
      data: patch,
      select: ORG_SELECT,
    });

    await this.audit.log({
      action: 'ORG_UPDATED',
      entityType: 'Organization',
      entityId: organizationId,
      organizationId,
      userId: this.scope.actorId(),
      metadata: this.auditMetadata(patch),
    });

    return organization;
  }

  async listTeam(requestedOrgId: string, query: TeamQueryDto = {}) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const limit = Math.min(Math.max(query.limit ?? 200, 1), 200);

    return this.prisma.user.findMany({
      where: { organizationId, role: { in: [...TEAM_ROLES] } },
      select: TEAM_MEMBER_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(query.cursor
        ? { skip: 1, cursor: { id: query.cursor } }
        : {}),
    });
  }

  async inviteTeamMember(requestedOrgId: string, data: InviteTeamMemberDto) {
    const organizationId = this.scope.resolve(requestedOrgId);
    await this.requireOrganization(organizationId);
    const actor = await this.requireActor();

    if (!isTeamRole(data.role)) {
      throw new BadRequestException('Ese tipo de cuenta no existe.');
    }
    this.assertAssignableRole(actor.role, data.role);

    const email = data.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (exists) throw new ConflictException('Ese correo ya tiene una cuenta.');

    const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        email,
        password: hash,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        role: data.role,
        organizationId,
        provider: 'email',
        active: true,
      },
      select: TEAM_MEMBER_SELECT,
    });

    await this.audit.log({
      action: 'TEAM_MEMBER_INVITED',
      entityType: 'User',
      entityId: user.id,
      organizationId,
      userId: actor.id,
      metadata: { email, role: data.role },
    });

    return user;
  }

  async updateTeamMember(
    requestedOrgId: string,
    userId: string,
    data: UpdateTeamMemberDto,
  ) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const actor = await this.requireActor();
    if (data.role === undefined && data.active === undefined && data.password === undefined) {
      throw new BadRequestException('No hay nada que cambiar.');
    }
    if (data.role !== undefined) {
      if (!isTeamRole(data.role)) throw new BadRequestException('Ese tipo de cuenta no existe.');
      this.assertAssignableRole(actor.role, data.role);
    }

    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: { id: true, role: true, active: true },
    });
    if (!user) throw new NotFoundException('Esa persona ya no está en el equipo.');

    if (user.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Esa cuenta es de ExperienceBT y solo ExperienceBT la cambia.');
    }
    if (!isTeamRole(user.role)) {
      throw new ForbiddenException('Esa cuenta no se administra desde aquí.');
    }

    this.assertCanManage(actor.role, user.role);
    if (userId === actor.id) {
      if (data.role !== undefined && data.role !== user.role) {
        throw new ForbiddenException('No puedes cambiar tu propio tipo de cuenta.');
      }
      if (data.active === false) {
        throw new ForbiddenException('No puedes desactivar tu propia cuenta.');
      }
    }

    if (data.password !== undefined) {
      if (userId === actor.id) {
        throw new ForbiddenException('Tu contraseña se cambia desde tu menú de cuenta.');
      }
      // Poner contraseña es poder entrar como esa persona: nunca a alguien de tu mismo nivel.
      if (actor.role !== UserRole.SUPER_ADMIN && rankOf(user.role) >= rankOf(actor.role)) {
        throw new ForbiddenException('Esa persona tiene tus mismos permisos: pídele que use «¿Olvidaste tu contraseña?».');
      }
    }
    const password = data.password === undefined ? undefined : await bcrypt.hash(data.password, BCRYPT_ROUNDS);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(data.role !== undefined ? { role: data.role } : {}),
          ...(data.active !== undefined ? { active: data.active } : {}),
          ...(password !== undefined ? { password, passwordResetToken: null, passwordResetAt: null } : {}),
        },
        select: TEAM_MEMBER_SELECT,
      });
      // Sin acceso o con otra contraseña, lo que tuviera abierto se cierra en ese momento.
      if (data.active === false || password !== undefined) await tx.session.deleteMany({ where: { userId: user.id } });
      if (password !== undefined) await tx.stationCredential.deleteMany({ where: { userId: user.id } });
      return saved;
    });

    await this.audit.log({
      action: 'TEAM_MEMBER_UPDATED',
      entityType: 'User',
      entityId: userId,
      organizationId,
      userId: actor.id,
      metadata: {
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
        ...(password !== undefined ? { passwordReset: true } : {}),
      },
    });

    return updated;
  }

  async getAuditLog(requestedOrgId: string, query: AuditQueryDto = {}) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);

    const last = query.cursor
      ? await this.prisma.auditEvent.findFirst({
          where: { id: query.cursor, organizationId },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !last) return [];
    const only = query.action ? [query.action] : query.actions?.split(',');
    const skip = query.skip?.split(',');
    const found = query.q?.trim() ? await this.searchAudit(organizationId, query, { limit, last, only, skip }) : null;

    const rows = await this.prisma.auditEvent.findMany({
      where: found
        ? { id: { in: found } }
        : {
            organizationId,
            ...(query.entityId ? { entityId: query.entityId } : {}),
            action: { in: only, notIn: skip },
            createdAt: {
              gte: query.from ? new Date(query.from) : undefined,
              lte: query.to ? new Date(query.to) : undefined,
            },
            // El tope de fecha deja que el índice empiece donde quedó.
            ...(last
              ? {
                  AND: [
                    { createdAt: { lte: last.createdAt } },
                    { OR: [{ createdAt: { lt: last.createdAt } }, { id: { lt: last.id } }] },
                  ],
                }
              : {}),
          },
      select: AUDIT_SELECT,
      take: limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    // Una auditoría sin «quién» no sirve: el id solo no le dice nada a nadie.
    const ids = [...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))];
    const users = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const names = new Map(
      users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]),
    );

    return rows.map((r) => ({
      ...r,
      userName: (r.userId && names.get(r.userId)) || null,
    }));
  }

  /** Busca por persona, por el nombre del cambio o por cualquiera de sus datos, en todo el historial. */
  private async searchAudit(
    organizationId: string,
    query: AuditQueryDto,
    page: { limit: number; last: { id: string; createdAt: Date } | null; only?: string[]; skip?: string[] },
  ): Promise<string[]> {
    const text = query.q!.trim();
    const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
    const people = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User"
      WHERE "firstName" || ' ' || "lastName" ILIKE ${like} OR "email" ILIKE ${like}
      LIMIT 500`;
    const and = [Prisma.sql`"organizationId" = ${organizationId}`];
    if (page.only) and.push(Prisma.sql`"action" = ANY(${page.only})`);
    if (page.skip) and.push(Prisma.sql`"action" <> ALL(${page.skip})`);
    if (query.entityId) and.push(Prisma.sql`"entityId" = ${query.entityId}`);
    if (query.from) and.push(Prisma.sql`"createdAt" >= ${new Date(query.from)}`);
    if (query.to) and.push(Prisma.sql`"createdAt" <= ${new Date(query.to)}`);
    if (page.last) and.push(Prisma.sql`("createdAt", "id") < (${page.last.createdAt}, ${page.last.id})`);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "AuditEvent"
      WHERE ${Prisma.join(and, ' AND ')}
        AND (
          "userId" = ANY(${people.map((p) => p.id)})
          OR "action" = ANY(${query.named?.split(',') ?? []})
          OR EXISTS (
            SELECT 1
            FROM jsonb_each_text(CASE WHEN jsonb_typeof("metadata") = 'object' THEN "metadata" ELSE '{}'::jsonb END) AS data
            WHERE data.key <> 'userAgent' AND data.value ILIKE ${like}
          )
        )
      ORDER BY "createdAt" DESC, "id" DESC
      LIMIT ${page.limit}`;
    return rows.map((r) => r.id);
  }

  async getSaasCapabilities(requestedOrgId?: string) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const organization = await this.requireOrganization(organizationId);

    const [events, terminals, apiKeys, waitlist, transfers, payouts] =
      await Promise.all([
        this.prisma.event.count({ where: { organizationId } }),
        this.prisma.posTerminal.count({ where: { organizationId } }),
        this.prisma.apiKey.count({ where: { organizationId, active: true } }),
        this.prisma.waitlistEntry.count({
          where: { event: { organizationId }, status: 'PENDING' },
        }),
        this.prisma.ticketTransfer.count({
          where: { ticket: { event: { organizationId } } },
        }),
        this.prisma.promoterPayout.count({ where: { organizationId } }),
      ]);

    return {
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        verified: organization.verified,
      },
      metrics: {
        events,
        terminals,
        apiKeys,
        waitlistPending: waitlist,
        transfers,
        payouts,
      },
      modules: {
        multiTenant: true,
        seatMaps: true,
        posTaquilla: terminals > 0,
        resale: organization.allowResale,
        dynamicPricing: true,
        fraud: true,
        campaigns: true,
        channels: true,
        reporting: true,
        waitlist: true,
        ticketTransfer: true,
        apiPartners: true,
        auditLog: true,
        teamManagement: true,
        mercadopagoPayments: true,
        banortePayments: false,
        settlements: payouts > 0,
        cfdiSandbox: true,
        partnerApiKeys: true,
      },
      roadmap: [
        {
          id: 'cfdi',
          label: 'Facturación CFDI 4.0',
          status: 'partial',
          priority: 'high',
          note: 'Sandbox stamp live; PAC production pending',
        },
        {
          id: 'sso',
          label: 'SSO Google / Microsoft',
          status: 'partial',
          priority: 'high',
          note: 'OAuth wired; set GOOGLE_* / MICROSOFT_* env',
        },
        {
          id: 'season',
          label: 'Abonos y temporadas',
          status: 'partial',
          priority: 'medium',
          note: 'CRUD + purchase demo',
        },
        {
          id: 'mobile',
          label: 'Scanner PWA offline',
          status: 'partial',
          priority: 'medium',
          note: 'Admin scanner queues offline scans',
        },
        {
          id: 'mercadopago-prod',
          label: 'Mercado Pago Checkout Pro (token + webhook)',
          status: 'partial',
          priority: 'high',
          note: 'Falta MP_ACCESS_TOKEN / MP_WEBHOOK_SECRET en .env del VPS',
        },
        {
          id: 'settlements',
          label: 'Liquidaciones SPEI a promotor',
          status: 'partial',
          priority: 'high',
          note: 'PromoterPayout list + mark paid; bank rail pending',
        },
        {
          id: 'channels',
          label: 'Cuotas de canal enforced',
          status: 'done',
          priority: 'high',
        },
      ],
    };
  }

  private async requireOrganization(organizationId: string): Promise<OrgRow> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: ORG_SELECT,
    });
    if (!organization) throw new NotFoundException('No encontramos esa organización.');
    return organization;
  }

  /** Roles strictly above the actor are forbidden; peers remain assignable. */
  private assertAssignableRole(actorRole: UserRole, role: UserRole): void {
    if (actorRole === UserRole.SUPER_ADMIN) return;
    if (rankOf(role) > rankOf(actorRole)) {
      throw new ForbiddenException('No puedes dar más permisos de los que tienes.');
    }
  }

  private assertCanManage(actorRole: UserRole, targetRole: UserRole): void {
    if (actorRole === UserRole.SUPER_ADMIN) return;
    if (rankOf(targetRole) > rankOf(actorRole)) {
      throw new ForbiddenException('No puedes cambiar a alguien con más permisos que tú.');
    }
  }

  private async requireActor(): Promise<{ id: string; role: UserRole }> {
    const userId = this.scope.actorId();
    if (!userId) throw new ForbiddenException('Authentication required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
    if (!user) throw new ForbiddenException('Authentication required');
    return user;
  }

  private auditMetadata(
    patch: Prisma.OrganizationUpdateInput,
  ): Record<string, unknown> {
    const metadata: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) metadata[key] = value;
    }
    return metadata;
  }
}
