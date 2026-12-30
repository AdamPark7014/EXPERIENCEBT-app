import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { DomainAutomationService } from '../ai-studio/domains/domain-automation.service';
import { PrismaService } from '../prisma/prisma.service';
import { newAccountSecrets, resetPathFor } from './platform-accounts';
import type { CreateAccountDto, CreateClientAccountDto, UpdateServicePlanDto } from './platform.dto';
import {
  ServicePlanError,
  describeServicePlan,
  domainLifecycleFor,
  normalizeServicePlan,
  readServicePlan,
  type ServicePlan,
} from './service-plan';

const ACCOUNT_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  active: true,
  lastLogin: true,
  createdAt: true,
  twoFactorEnabled: true,
} satisfies Prisma.UserSelect;

/** Cuentas que se ven en la ficha del cliente (no compradores). */
const CLIENT_TEAM_ROLES: UserRole[] = [
  UserRole.PROMOTER,
  UserRole.ADMIN,
  UserRole.VENUE_MANAGER,
  UserRole.TAQUILLA,
  UserRole.SCANNER,
];

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * Operación de la plataforma ExperienceBT (solo SUPER_ADMIN, admin.experiencebt.com.mx):
 * modalidad de servicio de cada cliente, cuentas del cliente y equipo interno.
 */
@Injectable()
export class PlatformService {
  private readonly logger = new Logger(PlatformService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly domains: DomainAutomationService,
  ) {}

  // ── Modalidad de servicio ─────────────────────────────────────────────

  async getServicePlan(orgId: string) {
    const org = await this.requireClient(orgId);
    const plan = readServicePlan(org.settings, org.commissionRate);
    return this.planView(plan, org.settings);
  }

  /** Resumen de todos los clientes (para la lista de Clientes). */
  async listServicePlans() {
    const rows = await this.prisma.organization.findMany({
      where: { tenantTheme: { isNot: null } },
      select: { id: true, settings: true, commissionRate: true },
    });
    return rows.map((row) => {
      const plan = readServicePlan(row.settings, row.commissionRate);
      return { organizationId: row.id, mode: plan.mode, status: plan.status, summary: describeServicePlan(plan) };
    });
  }

  async updateServicePlan(orgId: string, input: UpdateServicePlanDto, actorId?: string) {
    const org = await this.requireClient(orgId);
    const current = readServicePlan(org.settings, org.commissionRate);
    let next: ServicePlan;
    try {
      next = normalizeServicePlan(input, current);
    } catch (err) {
      if (err instanceof ServicePlanError) throw new BadRequestException(err.message);
      throw err;
    }
    next.updatedAt = new Date().toISOString();

    const settings = { ...asObject(org.settings), servicePlan: next };
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: settings as Prisma.InputJsonValue, commissionRate: next.commissionRate },
    });

    // La vigencia del dominio sigue al plan (si el cliente ya tiene dominios automáticos).
    let domainSynced = false;
    if (asObject(org.settings).domains) {
      try {
        await this.domains.setLifecycle(orgId, domainLifecycleFor(next));
        domainSynced = true;
      } catch (err) {
        this.logger.warn(`Plan de ${orgId}: no se pudo ajustar la vigencia del dominio: ${String(err)}`);
      }
    }

    await this.audit.log({
      action: 'PLATFORM_SERVICE_PLAN_UPDATED',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: actorId,
      metadata: { before: current, after: next, domainSynced },
    });

    const fresh = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
    return this.planView(next, fresh?.settings ?? settings);
  }

  private planView(plan: ServicePlan, settings: unknown) {
    const domains = asObject(asObject(settings).domains);
    const lifecycle = domainLifecycleFor(plan);
    return {
      plan,
      summary: describeServicePlan(plan),
      domain: {
        managed: Object.keys(domains).length > 0,
        mode: typeof domains.mode === 'string' ? domains.mode : null,
        expected: lifecycle.mode,
        inSync: Object.keys(domains).length === 0 || domains.mode === lifecycle.mode,
      },
    };
  }

  // ── Cuentas del cliente ───────────────────────────────────────────────

  async listClientAccounts(orgId: string) {
    await this.requireClient(orgId);
    return this.prisma.user.findMany({
      where: { organizationId: orgId, role: { in: CLIENT_TEAM_ROLES } },
      select: ACCOUNT_SELECT,
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createClientAccount(orgId: string, data: CreateClientAccountDto, actorId?: string) {
    await this.requireClient(orgId);
    const role = UserRole[data.role];
    return this.createAccount({ ...data, role, organizationId: orgId }, actorId, 'PLATFORM_CLIENT_ACCOUNT_CREATED');
  }

  async setClientAccountActive(orgId: string, userId: string, active: boolean, actorId?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: orgId, role: { in: CLIENT_TEAM_ROLES } },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Cuenta no encontrada en este cliente');
    return this.setActive(userId, active, actorId, orgId);
  }

  async resetClientAccountPassword(orgId: string, userId: string, actorId?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: orgId, role: { in: CLIENT_TEAM_ROLES } },
      select: { id: true, active: true },
    });
    if (!user) throw new NotFoundException('Cuenta no encontrada en este cliente');
    return this.renewAccess(user, orgId, actorId);
  }

  /** Para alguien del equipo de ExperienceBT que perdió su contraseña o el teléfono con sus dos pasos. */
  async resetInternalMemberPassword(userId: string, actorId?: string) {
    // La propia se cambia desde «Mi cuenta», con la contraseña actual y el código.
    if (userId === actorId) throw new ForbiddenException('Tu contraseña se cambia desde tu cuenta.');
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: UserRole.SUPER_ADMIN },
      select: { id: true, active: true },
    });
    if (!user) throw new NotFoundException('Miembro no encontrado');
    return this.renewAccess(user, null, actorId);
  }

  private async renewAccess(user: { id: string; active: boolean }, orgId: string | null, actorId?: string) {
    const userId = user.id;
    if (!user.active) throw new BadRequestException('Reactiva la cuenta antes de darle una contraseña nueva.');
    const secrets = await newAccountSecrets();
    const account = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id: userId },
        data: {
          password: secrets.passwordHash,
          passwordResetToken: secrets.resetHash,
          passwordResetAt: secrets.expiresAt,
          // También es la salida de quien perdió el teléfono con su verificación en dos pasos.
          twoFactorEnabled: false,
          twoFactorSecret: null,
        },
        select: ACCOUNT_SELECT,
      });
      await tx.session.deleteMany({ where: { userId } });
      // La copia guardada de una estación ya no abriría la cuenta.
      await tx.stationCredential.deleteMany({ where: { userId } });
      return saved;
    });
    await this.audit.log({
      action: 'PLATFORM_ACCOUNT_PASSWORD_RESET',
      entityType: 'User',
      entityId: userId,
      organizationId: orgId ?? undefined,
      userId: actorId,
    });
    return {
      account,
      tempPassword: secrets.tempPassword,
      resetPath: resetPathFor(secrets.resetToken, account.email),
      expiresAt: secrets.expiresAt.toISOString(),
    };
  }

  // ── Equipo interno de ExperienceBT ────────────────────────────────────

  listInternalTeam() {
    return this.prisma.user.findMany({
      where: { role: UserRole.SUPER_ADMIN },
      select: ACCOUNT_SELECT,
      orderBy: [{ active: 'desc' }, { createdAt: 'asc' }],
    });
  }

  createInternalMember(data: CreateAccountDto, actorId?: string) {
    return this.createAccount(
      { ...data, role: UserRole.SUPER_ADMIN, organizationId: null },
      actorId,
      'PLATFORM_TEAM_MEMBER_CREATED',
    );
  }

  async setInternalMemberActive(userId: string, active: boolean, actorId?: string) {
    if (userId === actorId && !active) {
      throw new ForbiddenException('No puedes desactivar tu propia cuenta');
    }
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: UserRole.SUPER_ADMIN },
      select: { id: true, active: true },
    });
    if (!user) throw new NotFoundException('Miembro no encontrado');
    if (!active && user.active) {
      const others = await this.prisma.user.count({
        where: { role: UserRole.SUPER_ADMIN, active: true, id: { not: userId } },
      });
      if (others === 0) throw new BadRequestException('Debe quedar al menos una cuenta activa del equipo');
    }
    return this.setActive(userId, active, actorId);
  }

  // ── Internos ──────────────────────────────────────────────────────────

  private async createAccount(
    data: { email: string; firstName: string; lastName: string; role: UserRole; organizationId: string | null },
    actorId: string | undefined,
    action: string,
  ) {
    const email = data.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Ese correo ya tiene cuenta');

    const secrets = await newAccountSecrets();
    const user = await this.prisma.user.create({
      data: {
        email,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        role: data.role,
        organizationId: data.organizationId,
        password: secrets.passwordHash,
        provider: 'email',
        active: true,
        emailVerified: false,
        passwordResetToken: secrets.resetHash,
        passwordResetAt: secrets.expiresAt,
      },
      select: ACCOUNT_SELECT,
    });

    await this.audit.log({
      action,
      entityType: 'User',
      entityId: user.id,
      organizationId: data.organizationId ?? undefined,
      userId: actorId,
      metadata: { email, role: data.role },
    });

    return {
      account: user,
      // Se muestran una sola vez; nunca se guardan en claro.
      tempPassword: secrets.tempPassword,
      resetPath: resetPathFor(secrets.resetToken, email),
      expiresAt: secrets.expiresAt.toISOString(),
    };
  }

  private async setActive(userId: string, active: boolean, actorId?: string, orgId?: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { active }, select: ACCOUNT_SELECT });
      // Al desactivar se cierran sus sesiones al momento.
      if (!active) await tx.session.deleteMany({ where: { userId } });
      return user;
    });
    await this.audit.log({
      action: active ? 'PLATFORM_ACCOUNT_ACTIVATED' : 'PLATFORM_ACCOUNT_DEACTIVATED',
      entityType: 'User',
      entityId: userId,
      organizationId: orgId,
      userId: actorId,
    });
    return updated;
  }

  private async requireClient(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, settings: true, commissionRate: true, tenantTheme: { select: { id: true } } },
    });
    if (!org?.tenantTheme) throw new NotFoundException('Cliente no encontrado');
    return org;
  }
}
