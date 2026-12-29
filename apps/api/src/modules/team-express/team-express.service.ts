import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { openCredentials, sealCredentials } from '@boletera/payments';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../../common/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { LlmClientService } from '../ai-studio/llm/llm-client.service';
import { levelOf, type Level } from '../conversations/conversation-access';
import { newAccountSecrets, resetPathFor } from '../platform/platform-accounts';
import { PrismaService } from '../prisma/prisma.service';
import {
  EXPRESS_PLAN_SCHEMA,
  EXPRESS_PLAN_SYSTEM,
  MAX_TEXT,
  normalizePlan,
  parseExpressText,
  stationLogin,
  type ExpressPlan,
} from './express-plan';
import { canManageTeam, canSeeTeam, checkVaultPass, issueVaultPass, stationPassword } from './vault-access';

const BCRYPT_ROUNDS = 12;
const FIELD_ROLES = ['TAQUILLA', 'SCANNER'] as const;

type EventRow = { id: string; title: string; organizationId: string };

export type CreatedStation = { userId: string; name: string; role: string; login: string; password: string; saved: boolean };
export type CreatedPerson = { userId: string; name: string; email: string; role: string; tempPassword: string; resetPath: string };

function vaultKey(): string | undefined {
  return process.env.ACCESS_VAULT_KEY?.trim() || undefined;
}

function passSecret(): string {
  const secret = process.env.JWT_SECRET ?? '';
  if (secret.length < 16) throw new ServiceUnavailableException('El servidor no tiene llave para la bóveda');
  return secret;
}

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/);
  if (parts.length <= 1) return { firstName: parts[0] ?? '', lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1]! };
}

/**
 * Equipo y accesos de un evento (fase 2 del panel del promotor, 16-12-2026): alta exprés con un texto, interruptores
 * para habilitar o apagar accesos y bóveda de contraseñas de estaciones con candado, pase de 10 minutos y registro.
 *
 * Quién puede qué sale de `vault-access.ts`; el nivel es el mismo de la conversación (`levelOf`).
 */
@Injectable()
export class TeamExpressService {
  private readonly logger = new Logger(TeamExpressService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly llm: LlmClientService,
  ) {}

  private async access(eventId: string, user: AuthenticatedUser, need: 'see' | 'manage'): Promise<{ event: EventRow; level: Level }> {
    const event = await this.prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true, organizationId: true } });
    const level = event ? levelOf({ userId: user.sub, role: user.role, organizationId: user.organizationId ?? null }, event.organizationId) : 'ninguno';
    const ok = need === 'manage' ? canManageTeam(level) : canSeeTeam(level);
    if (!event || !ok) throw new ForbiddenException('Sin acceso al equipo de este evento');
    return { event, level };
  }

  /** Bóveda lista: hay llave para cifrar. Sin llave el alta funciona, pero las contraseñas solo se ven una vez. */
  private vaultReady(): boolean {
    try {
      openCredentials(sealCredentials({ t: '1' }, 'probe', vaultKey()), 'probe', vaultKey());
      return true;
    } catch {
      return false;
    }
  }

  // ── Lista ─────────────────────────────────────────────────────────────

  async team(eventId: string, user: AuthenticatedUser) {
    const { event, level } = await this.access(eventId, user, 'see');
    const assignments = await this.prisma.eventAssignment.findMany({
      where: { eventId },
      select: {
        station: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            active: true,
            lastLogin: true,
            stationCredential: { select: { id: true, rotatedAt: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const stations = [];
    const people = [];
    for (const a of assignments) {
      const u = a.user;
      if ((FIELD_ROLES as readonly string[]).includes(u.role)) {
        stations.push({
          userId: u.id,
          name: a.station || [u.firstName, u.lastName].filter(Boolean).join(' '),
          role: u.role,
          login: u.email,
          active: u.active,
          lastLogin: u.lastLogin,
          inVault: !!u.stationCredential,
        });
      } else {
        people.push({
          userId: u.id,
          name: [u.firstName, u.lastName].filter(Boolean).join(' '),
          email: u.email,
          role: u.role,
          active: u.active,
          lastLogin: u.lastLogin,
          isSelf: u.id === user.sub,
        });
      }
    }

    return {
      event: { id: event.id, title: event.title },
      canManage: canManageTeam(level),
      aiReady: this.llm.isConfigured(),
      vaultReady: this.vaultReady(),
      stations,
      people,
    };
  }

  // ── Alta exprés ───────────────────────────────────────────────────────

  private async existingStationNames(eventId: string): Promise<string[]> {
    const rows = await this.prisma.eventAssignment.findMany({ where: { eventId, station: { not: null } }, select: { station: true } });
    return rows.map((r) => r.station!).filter(Boolean);
  }

  /** Interpreta el texto. No crea nada: devuelve la lista para revisar. */
  async plan(eventId: string, user: AuthenticatedUser, text: string): Promise<ExpressPlan & { source: 'ia' | 'reglas' }> {
    await this.access(eventId, user, 'manage');
    const clean = (text ?? '').trim().slice(0, MAX_TEXT);
    if (!clean) throw new BadRequestException('Escriba qué equipo necesita el evento');
    const existing = await this.existingStationNames(eventId);

    if (this.llm.isConfigured()) {
      try {
        const raw = await this.llm.json<{ stations: unknown; people: unknown; notes: unknown }>({
          proceso: 'alta-expres',
          system: EXPRESS_PLAN_SYSTEM,
          user: clean,
          schema: EXPRESS_PLAN_SCHEMA as unknown as Record<string, unknown>,
          effort: 'low',
        });
        return { ...normalizePlan(raw, existing), source: 'ia' };
      } catch (err) {
        // Si la IA falla, el intérprete de reglas responde igual: el alta no depende de ella.
        this.logger.warn(`Alta exprés sin IA: ${(err as Error).message}`);
      }
    }
    return { ...normalizePlan(parseExpressText(clean), existing), source: 'reglas' };
  }

  /**
   * Crea lo revisado. La lista vuelve a pasar por `normalizePlan`, así que lo que mande el navegador no se salta los
   * topes ni la numeración. Las contraseñas se devuelven aquí una sola vez; las de estaciones además quedan en la
   * bóveda cifradas.
   */
  async apply(eventId: string, user: AuthenticatedUser, input: { stations?: unknown; people?: unknown }) {
    const { event } = await this.access(eventId, user, 'manage');
    const plan = normalizePlan({ ...input, notes: [] }, await this.existingStationNames(eventId));
    if (plan.stations.length === 0 && plan.people.length === 0) throw new BadRequestException('No hay nada que crear');

    const ready = this.vaultReady();
    const notes = [...plan.notes];
    const stations: CreatedStation[] = [];
    const people: CreatedPerson[] = [];

    for (const s of plan.stations) {
      const login = stationLogin(s.name, eventId);
      if (await this.prisma.user.findUnique({ where: { email: login }, select: { id: true } })) {
        notes.push(`«${s.name}» ya existe; no se repitió.`);
        continue;
      }
      const password = stationPassword();
      const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      const created = await this.prisma.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            email: login,
            password: hash,
            firstName: s.name,
            lastName: '',
            role: s.role,
            organizationId: event.organizationId,
            provider: 'email',
            active: true,
            eventScoped: true,
          },
          select: { id: true },
        });
        await tx.eventAssignment.create({
          data: { userId: u.id, eventId, organizationId: event.organizationId, station: s.name, createdById: user.sub },
        });
        if (ready) {
          await tx.stationCredential.create({
            data: {
              userId: u.id,
              eventId,
              organizationId: event.organizationId,
              sealed: sealCredentials({ login, password }, `station:${u.id}`, vaultKey()),
            },
          });
        }
        return u;
      });
      stations.push({ userId: created.id, name: s.name, role: s.role, login, password, saved: ready });
    }

    for (const p of plan.people) {
      if (!p.email) {
        notes.push(`A ${p.name || 'una persona'} le falta el correo; agréguelo para darle acceso.`);
        continue;
      }
      const email = p.email.toLowerCase();
      if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
        notes.push(`${email} ya tiene cuenta; no se creó otra.`);
        continue;
      }
      const role = p.role === 'VENUE_MANAGER' ? 'VENUE_MANAGER' : 'PROMOTER';
      const secrets = await newAccountSecrets();
      const name = splitName(p.name || email.split('@')[0]!);
      const created = await this.prisma.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            email,
            password: secrets.passwordHash,
            firstName: name.firstName,
            lastName: name.lastName,
            role,
            organizationId: event.organizationId,
            provider: 'email',
            active: true,
            eventScoped: true,
            emailVerified: false,
            passwordResetToken: secrets.resetHash,
            passwordResetAt: secrets.expiresAt,
          },
          select: { id: true },
        });
        await tx.eventAssignment.create({ data: { userId: u.id, eventId, organizationId: event.organizationId, createdById: user.sub } });
        return u;
      });
      people.push({
        userId: created.id,
        name: p.name || email,
        email,
        role,
        tempPassword: secrets.tempPassword,
        resetPath: resetPathFor(secrets.resetToken, email),
      });
    }

    await this.audit.log({
      action: 'TEAM_EXPRESS_CREATED',
      entityType: 'Event',
      entityId: eventId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: {
        eventId,
        stations: stations.map((s) => ({ userId: s.userId, name: s.name, role: s.role })),
        people: people.map((p) => ({ userId: p.userId, email: p.email, role: p.role })),
      },
    });

    return { stations, people, notes, vaultReady: ready };
  }

  // ── Interruptores ─────────────────────────────────────────────────────

  private async member(eventId: string, userId: string) {
    const row = await this.prisma.eventAssignment.findUnique({
      where: { userId_eventId: { userId, eventId } },
      select: { user: { select: { id: true, role: true, email: true } } },
    });
    if (!row) throw new NotFoundException('Esa cuenta no es del equipo de este evento');
    return row.user;
  }

  async setActive(eventId: string, user: AuthenticatedUser, userId: string, active: boolean) {
    const { event } = await this.access(eventId, user, 'manage');
    const target = await this.member(eventId, userId);
    if (target.id === user.sub && !active) throw new BadRequestException('No puede apagar su propio acceso');
    if (target.role === 'SUPER_ADMIN' || target.role === 'ADMIN') throw new ForbiddenException('Ese acceso se administra desde Clientes');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { active } });
      // Al apagar se cierran sus sesiones al momento; el token ya emitido además se rechaza por usuario inactivo.
      if (!active) await tx.session.deleteMany({ where: { userId } });
    });
    await this.audit.log({
      action: active ? 'TEAM_MEMBER_ENABLED' : 'TEAM_MEMBER_DISABLED',
      entityType: 'User',
      entityId: userId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: { eventId, email: target.email },
    });
    return { userId, active };
  }

  /** Apaga o prende todas las estaciones del evento de un golpe (cierre de puertas, incidente). */
  async setFieldActive(eventId: string, user: AuthenticatedUser, active: boolean) {
    const { event } = await this.access(eventId, user, 'manage');
    const rows = await this.prisma.eventAssignment.findMany({
      where: { eventId, user: { role: { in: [...FIELD_ROLES] } } },
      select: { userId: true },
    });
    const ids = rows.map((r) => r.userId);
    if (ids.length) {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.updateMany({ where: { id: { in: ids } }, data: { active } });
        if (!active) await tx.session.deleteMany({ where: { userId: { in: ids } } });
      });
    }
    await this.audit.log({
      action: active ? 'TEAM_FIELD_ENABLED' : 'TEAM_FIELD_DISABLED',
      entityType: 'Event',
      entityId: eventId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: { eventId, count: ids.length },
    });
    return { count: ids.length, active };
  }

  // ── Bóveda ────────────────────────────────────────────────────────────

  async openVault(eventId: string, user: AuthenticatedUser, password: string) {
    const { event } = await this.access(eventId, user, 'manage');
    // Cinco intentos fallidos en 10 minutos bloquean la bóveda para esa persona hasta que pase el plazo.
    const failures = await this.prisma.auditEvent.count({
      where: { userId: user.sub, action: 'VAULT_OPEN_FAILED', createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } },
    });
    if (failures >= 5) throw new HttpException('Demasiados intentos; espere 10 minutos', HttpStatus.TOO_MANY_REQUESTS);
    const me = await this.prisma.user.findUnique({ where: { id: user.sub }, select: { password: true } });
    const ok = !!me?.password && !!password && (await bcrypt.compare(password, me.password));
    await this.audit.log({
      action: ok ? 'VAULT_OPENED' : 'VAULT_OPEN_FAILED',
      entityType: 'StationCredential',
      entityId: eventId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: { eventId },
    });
    // 400 y no 401: un 401 haría que el panel cerrara la sesión de quien solo se equivocó de contraseña.
    if (!ok) throw new BadRequestException('La contraseña no coincide');
    const { pass, expiresAt } = issueVaultPass(user.sub, eventId, passSecret());
    return { pass, expiresAt: expiresAt.toISOString() };
  }

  private requirePass(eventId: string, user: AuthenticatedUser, pass: string | undefined) {
    if (!checkVaultPass(pass, user.sub, eventId, passSecret())) {
      // 423 (bloqueado): el panel cierra la bóveda y pide la contraseña otra vez, sin tocar la sesión.
      throw new HttpException('La bóveda se cerró; vuelva a escribir su contraseña', HttpStatus.LOCKED);
    }
  }

  private async stationCredential(eventId: string, userId: string) {
    const cred = await this.prisma.stationCredential.findUnique({ where: { userId }, select: { eventId: true, organizationId: true, sealed: true } });
    if (!cred || cred.eventId !== eventId) throw new NotFoundException('Esa estación no tiene contraseña en la bóveda');
    return cred;
  }

  async reveal(eventId: string, user: AuthenticatedUser, userId: string, pass: string | undefined) {
    const { event } = await this.access(eventId, user, 'manage');
    this.requirePass(eventId, user, pass);
    const cred = await this.stationCredential(eventId, userId);
    let secret: Record<string, string>;
    try {
      secret = openCredentials(cred.sealed, `station:${userId}`, vaultKey());
    } catch {
      throw new ServiceUnavailableException('No se pudo abrir esa contraseña; cámbiela por una nueva');
    }
    await this.audit.log({
      action: 'VAULT_REVEALED',
      entityType: 'StationCredential',
      entityId: userId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: { eventId, login: secret.login },
    });
    return { userId, login: secret.login, password: secret.password };
  }

  /** Pone una contraseña nueva a la estación y cierra sus sesiones (si alguien la tenía anotada, deja de servir). */
  async rotate(eventId: string, user: AuthenticatedUser, userId: string, pass: string | undefined) {
    const { event } = await this.access(eventId, user, 'manage');
    this.requirePass(eventId, user, pass);
    const target = await this.member(eventId, userId);
    if (!(FIELD_ROLES as readonly string[]).includes(target.role)) {
      throw new BadRequestException('Solo las estaciones tienen contraseña en la bóveda; a una persona se le restablece');
    }
    if (!this.vaultReady()) throw new ServiceUnavailableException('La bóveda no está configurada en el servidor');
    const password = stationPassword();
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const sealed = sealCredentials({ login: target.email, password }, `station:${userId}`, vaultKey());
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { password: hash, twoFactorEnabled: false, twoFactorSecret: null } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.stationCredential.upsert({
        where: { userId },
        create: { userId, eventId, organizationId: event.organizationId, sealed, rotatedAt: new Date() },
        update: { sealed, rotatedAt: new Date() },
      });
    });
    await this.audit.log({
      action: 'VAULT_ROTATED',
      entityType: 'StationCredential',
      entityId: userId,
      organizationId: event.organizationId,
      userId: user.sub,
      metadata: { eventId, login: target.email },
    });
    return { userId, login: target.email, password };
  }

  /** Registro de la bóveda y de los accesos del evento: quién vio, cambió, prendió o apagó qué. */
  async log(eventId: string, user: AuthenticatedUser) {
    const { event } = await this.access(eventId, user, 'manage');
    const rows = await this.prisma.auditEvent.findMany({
      where: {
        organizationId: event.organizationId,
        action: {
          in: [
            'VAULT_OPENED',
            'VAULT_OPEN_FAILED',
            'VAULT_REVEALED',
            'VAULT_ROTATED',
            'TEAM_EXPRESS_CREATED',
            'TEAM_MEMBER_ENABLED',
            'TEAM_MEMBER_DISABLED',
            'TEAM_FIELD_ENABLED',
            'TEAM_FIELD_DISABLED',
          ],
        },
        metadata: { path: ['eventId'], equals: eventId },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, action: true, entityId: true, userId: true, metadata: true, createdAt: true },
    });
    const actorIds = [...new Set(rows.map((r) => r.userId).filter((v): v is string => !!v))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, firstName: true, lastName: true, role: true } })
      : [];
    const byId = new Map(actors.map((a) => [a.id, a]));
    return rows.map((r) => {
      const a = r.userId ? byId.get(r.userId) : undefined;
      const meta = (r.metadata ?? {}) as Record<string, unknown>;
      return {
        id: r.id,
        action: r.action,
        at: r.createdAt,
        actor: a ? [a.firstName, a.lastName].filter(Boolean).join(' ') || 'Cuenta' : 'Sistema',
        actorIsEbt: a?.role === 'SUPER_ADMIN',
        subject: typeof meta.login === 'string' ? meta.login : typeof meta.email === 'string' ? meta.email : null,
        count: typeof meta.count === 'number' ? meta.count : null,
      };
    });
  }
}
