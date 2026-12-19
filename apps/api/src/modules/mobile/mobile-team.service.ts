import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenantScopeService } from '../tenant/tenant-scope.service';
import { isTeamRole, rankOf } from '../organization/team-roles';
import {
  eventPermissions,
  organizationPermissions,
  sanitizePermissions,
} from '../auth/effective-permissions';
import { ALL_PERMISSIONS, type Permission } from '../auth/permissions.decorator';
import { permissionsForRole } from '../auth/role-permissions';
import type {
  CreateTeamMemberDto,
  EventAssignmentInputDto,
  PermissionPolicyDto,
  RoleInputDto,
  TeamListQueryDto,
  UpdateTeamMemberScopeDto,
  UpsertAssignmentDto,
} from './mobile.dto';

const BCRYPT_ROUNDS = 12;

/**
 * Etiquetas en espanol para el catalogo de permisos.
 *
 * La app pinta un formulario con casillas; un operador no tiene por que saber
 * que `ticket:scan` significa "escanear en puerta". Viven aqui y no en la app
 * para que Android e iOS digan exactamente lo mismo.
 */
const PERMISSION_LABELS: Record<Permission, { label: string; group: string; hint: string }> = {
  'event:read': { group: 'Evento', label: 'Ver el evento', hint: 'Ficha, fechas, aforo y estado de venta.' },
  'event:write': { group: 'Evento', label: 'Editar el evento', hint: 'Fechas, canales, campañas y publicación.' },
  'price:write': { group: 'Evento', label: 'Cambiar precios', hint: 'Ofertas y reglas de precio dinámico.' },
  'venue:manage': { group: 'Evento', label: 'Gestionar el recinto', hint: 'Mapas, zonas y bloqueos del venue.' },
  'ticket:scan': { group: 'Acceso', label: 'Escanear en puerta', hint: 'Validar entradas y salidas.' },
  'access:manage': { group: 'Acceso', label: 'Configurar accesos', hint: 'Zonas, aforos y dispositivos de puerta.' },
  'order:read': { group: 'Ventas', label: 'Ver órdenes', hint: 'Consultar ventas y will call.' },
  'order:write': { group: 'Ventas', label: 'Vender y operar caja', hint: 'Checkout en taquilla, cortes y anulaciones.' },
  'payment:read': { group: 'Ventas', label: 'Ver pagos', hint: 'Estado de cobros y pasarela.' },
  'payment:refund': { group: 'Ventas', label: 'Reembolsar', hint: 'Devolver dinero por la pasarela.' },
  'analytics:read': { group: 'Reportes', label: 'Ver reportes', hint: 'Dashboards, ritmo de venta y aforo en vivo.' },
  'data:export': { group: 'Reportes', label: 'Exportar datos', hint: 'Descargar CSV y XLSX.' },
  'audit:read': { group: 'Gobierno', label: 'Ver auditoría', hint: 'Historial de acciones del equipo.' },
  'role:write': { group: 'Gobierno', label: 'Gestionar usuarios', hint: 'Crear cuentas y cambiar permisos.' },
  'tenant:manage': { group: 'Gobierno', label: 'Administrar el cliente', hint: 'Marca, dominios y facturación.' },
};

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Cliente',
  SCANNER: 'Control de acceso',
  ARTIST: 'Artista',
  TAQUILLA: 'Taquilla',
  VENUE_MANAGER: 'Encargado de recinto',
  PROMOTER: 'Promotor / organizador',
  ADMIN: 'Administrador',
  SUPER_ADMIN: 'Operador de plataforma',
};

const TEAM_ROLE_LIST: readonly UserRole[] = ['PROMOTER', 'VENUE_MANAGER', 'ADMIN', 'TAQUILLA', 'SCANNER'];

const MEMBER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  active: true,
  organizationId: true,
  eventScoped: true,
  lastLogin: true,
  createdAt: true,
  accessPolicy: { select: { grants: true, revokes: true, note: true } },
  accessRole: { select: { id: true, name: true, permissions: true } },
  eventAssignments: {
    select: {
      eventId: true,
      grants: true,
      revokes: true,
      station: true,
      event: { select: { id: true, title: true, slug: true, startsAt: true } },
    },
  },
} as const;

const ROLE_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
} as const;

type MemberRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  active: boolean;
  organizationId: string | null;
  eventScoped: boolean;
  lastLogin: Date | null;
  createdAt: Date;
  accessPolicy: { grants: string[]; revokes: string[]; note: string | null } | null;
  accessRole: { id: string; name: string; permissions: string[] } | null;
  eventAssignments: Array<{
    eventId: string;
    grants: string[];
    revokes: string[];
    station: string | null;
    event: { id: string; title: string; slug: string; startsAt: Date };
  }>;
};

type Actor = { id: string; role: UserRole; permissions: Permission[] };

@Injectable()
export class MobileTeamService {
  constructor(
    private prisma: PrismaService,
    private scope: TenantScopeService,
    private audit: AuditService,
  ) {}

  /** Catalogo para pintar el formulario de permisos, ya agrupado y etiquetado. */
  catalog() {
    return {
      permissions: ALL_PERMISSIONS.map((key) => ({ key, ...PERMISSION_LABELS[key] })),
      roles: (['SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'PROMOTER', 'ADMIN'] as const).map((role) => ({
        role,
        label: ROLE_LABELS[role],
        basePermissions: [...permissionsForRole(role)].sort(),
      })),
    };
  }

  async list(query: TeamListQueryDto) {
    const organizationId = this.scope.resolve(query.organizationId);
    const members = await this.prisma.user.findMany({
      where: {
        organizationId,
        role: { in: [...TEAM_ROLE_LIST] },
        ...(query.eventId
          ? {
              OR: [
                { eventScoped: false },
                { eventAssignments: { some: { eventId: query.eventId } } },
              ],
            }
          : {}),
      },
      select: MEMBER_SELECT,
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
      take: 300,
    });
    return members.map((member) => this.present(member));
  }

  async create(data: CreateTeamMemberDto) {
    const organizationId = this.scope.resolve(data.organizationId);
    const actor = await this.requireActor();
    if (!isTeamRole(data.role)) throw new BadRequestException('Rol no asignable');
    this.assertAssignableRole(actor.role, data.role);
    this.assertPolicyWithinActor(actor, data.policy);
    for (const assignment of data.events ?? []) this.assertPolicyWithinActor(actor, assignment);

    const email = data.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Ese correo ya tiene cuenta');

    const eventIds = (data.events ?? []).map((e) => e.eventId);
    await this.assertEventsBelong(organizationId, eventIds);
    if (data.eventScoped && eventIds.length === 0) {
      throw new BadRequestException(
        'Un usuario limitado a eventos necesita al menos un evento asignado; si no, no vería nada.',
      );
    }

    const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          password: hash,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          role: data.role,
          organizationId,
          provider: 'email',
          active: true,
          eventScoped: data.eventScoped ?? false,
          ...(data.accessRoleId ? { accessRoleId: await this.requireRole(organizationId, data.accessRoleId, actor) } : {}),
          ...(this.hasPolicy(data.policy)
            ? {
                accessPolicy: {
                  create: {
                    grants: sanitizePermissions(data.policy?.grants),
                    revokes: sanitizePermissions(data.policy?.revokes),
                  },
                },
              }
            : {}),
        },
        select: { id: true },
      });
      if (data.events?.length) {
        await tx.eventAssignment.createMany({
          data: data.events.map((e) => this.assignmentRow(created.id, organizationId, actor.id, e)),
        });
      }
      return tx.user.findUniqueOrThrow({ where: { id: created.id }, select: MEMBER_SELECT });
    });

    await this.audit.log({
      action: 'TEAM_MEMBER_CREATED_WITH_SCOPE',
      entityType: 'User',
      entityId: user.id,
      organizationId,
      userId: actor.id,
      metadata: {
        email,
        role: data.role,
        eventScoped: user.eventScoped,
        events: eventIds,
        grants: data.policy?.grants ?? [],
        revokes: data.policy?.revokes ?? [],
      },
    });

    return this.present(user);
  }

  async updateScope(userId: string, data: UpdateTeamMemberScopeDto) {
    const organizationId = this.scope.resolve(data.organizationId);
    const actor = await this.requireActor();
    this.assertNotSelf(actor, userId);
    const target = await this.requireMember(userId, organizationId);
    this.assertCanManage(actor.role, target.role);
    this.assertPolicyWithinActor(actor, data.policy);

    if (data.eventScoped === true) {
      const count = await this.prisma.eventAssignment.count({ where: { userId } });
      if (count === 0) {
        throw new BadRequestException(
          'Asigna al menos un evento antes de limitar al usuario; si no, dejaría de ver todo.',
        );
      }
    }

    const grants = sanitizePermissions(data.policy?.grants);
    const revokes = sanitizePermissions(data.policy?.revokes);
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.eventScoped !== undefined ? { eventScoped: data.eventScoped } : {}),
        ...(data.accessRoleId !== undefined
          ? { accessRoleId: data.accessRoleId ? await this.requireRole(organizationId, data.accessRoleId, actor) : null }
          : {}),
        ...(data.policy
          ? {
              accessPolicy: {
                upsert: {
                  create: { grants, revokes },
                  update: { grants, revokes },
                },
              },
            }
          : {}),
      },
      select: MEMBER_SELECT,
    });

    await this.audit.log({
      action: 'TEAM_MEMBER_SCOPE_UPDATED',
      entityType: 'User',
      entityId: userId,
      organizationId,
      userId: actor.id,
      metadata: { eventScoped: data.eventScoped, grants, revokes },
    });

    return this.present(user);
  }

  async upsertAssignment(userId: string, eventId: string, data: UpsertAssignmentDto) {
    const organizationId = this.scope.resolve(data.organizationId);
    const actor = await this.requireActor();
    this.assertNotSelf(actor, userId);
    const target = await this.requireMember(userId, organizationId);
    this.assertCanManage(actor.role, target.role);
    this.assertPolicyWithinActor(actor, data);
    await this.assertEventsBelong(organizationId, [eventId]);

    const row = this.assignmentRow(userId, organizationId, actor.id, { ...data, eventId });
    await this.prisma.eventAssignment.upsert({
      where: { userId_eventId: { userId, eventId } },
      create: row,
      update: { grants: row.grants, revokes: row.revokes, station: row.station },
    });

    await this.audit.log({
      action: 'EVENT_ASSIGNMENT_UPSERTED',
      entityType: 'EventAssignment',
      entityId: `${userId}:${eventId}`,
      organizationId,
      userId: actor.id,
      metadata: { grants: row.grants, revokes: row.revokes, station: row.station },
    });

    return this.present(await this.reload(userId));
  }

  async removeAssignment(userId: string, eventId: string, requestedOrgId?: string) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const actor = await this.requireActor();
    this.assertNotSelf(actor, userId);
    const target = await this.requireMember(userId, organizationId);
    this.assertCanManage(actor.role, target.role);

    const remaining = await this.prisma.eventAssignment.count({
      where: { userId, NOT: { eventId } },
    });
    if (target.eventScoped && remaining === 0) {
      throw new BadRequestException(
        'Es el único evento de un usuario limitado: quítale la limitación o asígnale otro antes.',
      );
    }

    await this.prisma.eventAssignment.deleteMany({ where: { userId, eventId, organizationId } });
    await this.audit.log({
      action: 'EVENT_ASSIGNMENT_REMOVED',
      entityType: 'EventAssignment',
      entityId: `${userId}:${eventId}`,
      organizationId,
      userId: actor.id,
    });
    return this.present(await this.reload(userId));
  }

  // ------------------------------------------------------- roles personalizados

  async listRoles(requestedOrgId?: string) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const roles = await this.prisma.accessRole.findMany({
      where: { organizationId },
      select: ROLE_SELECT,
      orderBy: { name: 'asc' },
    });
    return roles.map((r) => this.presentRole(r));
  }

  async createRole(data: RoleInputDto) {
    const organizationId = this.scope.resolve(data.organizationId);
    const actor = await this.requireActor();
    this.assertPolicyWithinActor(actor, { grants: data.permissions });
    const name = data.name.trim();
    const exists = await this.prisma.accessRole.findUnique({
      where: { organizationId_name: { organizationId, name } },
      select: { id: true },
    });
    if (exists) throw new ConflictException('Ya existe un rol con ese nombre');
    const role = await this.prisma.accessRole.create({
      data: {
        organizationId,
        name,
        description: data.description?.trim() || null,
        permissions: sanitizePermissions(data.permissions),
        createdById: actor.id,
      },
      select: ROLE_SELECT,
    });
    await this.audit.log({
      action: 'ACCESS_ROLE_CREATED',
      entityType: 'AccessRole',
      entityId: role.id,
      organizationId,
      userId: actor.id,
      metadata: { name, permissions: role.permissions },
    });
    return this.presentRole(role);
  }

  async updateRole(roleId: string, data: RoleInputDto) {
    const organizationId = this.scope.resolve(data.organizationId);
    const actor = await this.requireActor();
    this.assertPolicyWithinActor(actor, { grants: data.permissions });
    await this.requireRole(organizationId, roleId);
    const role = await this.prisma.accessRole.update({
      where: { id: roleId },
      data: {
        name: data.name.trim(),
        description: data.description?.trim() || null,
        permissions: sanitizePermissions(data.permissions),
      },
      select: ROLE_SELECT,
    });
    await this.audit.log({
      action: 'ACCESS_ROLE_UPDATED',
      entityType: 'AccessRole',
      entityId: role.id,
      organizationId,
      userId: actor.id,
      metadata: { name: role.name, permissions: role.permissions },
    });
    return this.presentRole(role);
  }

  async deleteRole(roleId: string, requestedOrgId?: string) {
    const organizationId = this.scope.resolve(requestedOrgId);
    const actor = await this.requireActor();
    await this.requireRole(organizationId, roleId);
    const inUse = await this.prisma.user.count({ where: { accessRoleId: roleId } });
    if (inUse > 0) {
      throw new BadRequestException(
        `Este rol lo usan ${inUse} usuario(s). Reasignalos antes de borrarlo; si no, perderian su alcance.`,
      );
    }
    await this.prisma.accessRole.delete({ where: { id: roleId } });
    await this.audit.log({
      action: 'ACCESS_ROLE_DELETED',
      entityType: 'AccessRole',
      entityId: roleId,
      organizationId,
      userId: actor.id,
    });
    return { ok: true };
  }

  private presentRole(role: {
    id: string;
    name: string;
    description: string | null;
    permissions: string[];
    createdAt: Date;
    updatedAt: Date;
    _count: { users: number };
  }) {
    return {
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: sanitizePermissions(role.permissions).sort(),
      usersCount: role._count.users,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }

  /** Un rol solo se asigna dentro de su propia organizacion. */
  private async requireRole(organizationId: string, roleId: string, actor?: Actor): Promise<string> {
    const role = await this.prisma.accessRole.findFirst({
      where: { id: roleId, organizationId },
      select: { id: true, permissions: true },
    });
    if (!role) throw new BadRequestException('El rol no pertenece a esta organización');
    // Un rol a la medida sustituye los permisos base: asignarlo es conceder todo lo que trae.
    if (actor) this.assertPolicyWithinActor(actor, { grants: role.permissions as Permission[] });
    return role.id;
  }

  /** Nadie se cambia a sí mismo rol, alcance ni permisos. */
  private assertNotSelf(actor: Actor, userId: string): void {
    if (actor.role !== UserRole.SUPER_ADMIN && actor.id === userId) {
      throw new ForbiddenException('No puedes cambiar tus propios permisos; pídelo a otro administrador');
    }
  }

  // ---------------------------------------------------------------- helpers

  private reload(userId: string): Promise<MemberRow> {
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: MEMBER_SELECT });
  }

  private present(member: MemberRow) {
    const orgPermissions = organizationPermissions(member.role, member.accessPolicy, member.accessRole);
    return {
      id: member.id,
      email: member.email,
      firstName: member.firstName,
      lastName: member.lastName,
      role: member.role,
      roleLabel: ROLE_LABELS[member.role] ?? member.role,
      accessRole: member.accessRole ? { id: member.accessRole.id, name: member.accessRole.name } : null,
      active: member.active,
      eventScoped: member.eventScoped,
      lastLogin: member.lastLogin,
      createdAt: member.createdAt,
      /** La base antes de afinar: el rol personalizado si lo hay, o el mapa del enum. */
      basePermissions: member.accessRole?.permissions?.length
        ? sanitizePermissions(member.accessRole.permissions).sort()
        : [...permissionsForRole(member.role)].sort(),
      policy: member.accessPolicy ?? { grants: [], revokes: [], note: null },
      /** Permisos efectivos en toda la organizacion. */
      permissions: orgPermissions,
      events: member.eventAssignments.map((a) => ({
        eventId: a.eventId,
        title: a.event.title,
        slug: a.event.slug,
        startsAt: a.event.startsAt,
        station: a.station,
        grants: a.grants,
        revokes: a.revokes,
        permissions: eventPermissions(member.role, member.accessPolicy, a, member.accessRole),
      })),
    };
  }

  private assignmentRow(
    userId: string,
    organizationId: string,
    createdById: string,
    input: EventAssignmentInputDto,
  ) {
    return {
      userId,
      eventId: input.eventId,
      organizationId,
      grants: sanitizePermissions(input.grants),
      revokes: sanitizePermissions(input.revokes),
      station: input.station?.trim() || null,
      createdById,
    };
  }

  private hasPolicy(policy?: PermissionPolicyDto): boolean {
    return Boolean(policy && ((policy.grants?.length ?? 0) > 0 || (policy.revokes?.length ?? 0) > 0));
  }

  /**
   * Nadie concede lo que no tiene.
   *
   * Sin esto, un PROMOTER podria crear un cajero con `payment:refund` —permiso
   * que el propio PROMOTER no posee— y reembolsar a traves de el.
   */
  private assertPolicyWithinActor(actor: Actor, policy?: PermissionPolicyDto | null) {
    if (actor.role === 'SUPER_ADMIN' || !policy?.grants?.length) return;
    const own = new Set(actor.permissions);
    const outside = sanitizePermissions(policy.grants).filter((p) => !own.has(p));
    if (outside.length > 0) {
      throw new ForbiddenException(`No puedes conceder permisos que no tienes: ${outside.join(', ')}`);
    }
  }

  private async assertEventsBelong(organizationId: string, eventIds: string[]) {
    if (eventIds.length === 0) return;
    const unique = Array.from(new Set(eventIds));
    const found = await this.prisma.event.count({ where: { id: { in: unique }, organizationId } });
    if (found !== unique.length) {
      throw new BadRequestException('Alguno de los eventos no pertenece a esta organización');
    }
  }

  private async requireMember(userId: string, organizationId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: { id: true, role: true, eventScoped: true },
    });
    if (!user) throw new NotFoundException('Miembro no encontrado');
    if (user.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Un operador de plataforma no se gestiona desde aquí');
    }
    return user;
  }

  private assertAssignableRole(actorRole: UserRole, role: UserRole): void {
    if (actorRole === UserRole.SUPER_ADMIN) return;
    if (rankOf(role) > rankOf(actorRole)) {
      throw new ForbiddenException('No puedes asignar un rol por encima del tuyo');
    }
  }

  private assertCanManage(actorRole: UserRole, targetRole: UserRole): void {
    if (actorRole === UserRole.SUPER_ADMIN) return;
    if (rankOf(targetRole) > rankOf(actorRole)) {
      throw new ForbiddenException('No puedes gestionar a alguien por encima de ti');
    }
  }

  private async requireActor(): Promise<Actor> {
    const userId = this.scope.actorId();
    if (!userId) throw new ForbiddenException('Authentication required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        accessPolicy: { select: { grants: true, revokes: true } },
        accessRole: { select: { permissions: true } },
      },
    });
    if (!user) throw new ForbiddenException('Authentication required');
    return {
      id: user.id,
      role: user.role,
      permissions: organizationPermissions(user.role, user.accessPolicy, user.accessRole),
    };
  }
}
