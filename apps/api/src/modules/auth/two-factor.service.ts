import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { isCredentialVaultReady, openCredentials, sealCredentials } from '@boletera/payments';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import type { SessionContext } from './auth.types';
import {
  backupHash,
  consumeCode,
  newBackupCodes,
  newSecret,
  otpauthUrl,
  type TwoFactorState,
} from './two-factor';

type Who = { sub: string; sid?: string };

const SELECT = {
  id: true,
  email: true,
  role: true,
  active: true,
  password: true,
  organizationId: true,
  twoFactorEnabled: true,
  twoFactorSecret: true,
} as const;

const FAILURE = 'AUTH_TWO_FACTOR_FAILED';

/**
 * Verificación en dos pasos de las cuentas del equipo. Cada quien la activa para sí; quien pierde su teléfono y sus
 * códigos de respaldo la recupera con «Contraseña nueva» desde la ficha del cliente, que también la apaga.
 */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async status(userId: string) {
    const user = await this.load(userId);
    const available = isCredentialVaultReady() && user.role !== UserRole.CUSTOMER && !!user.password;
    let backupLeft = 0;
    if (user.twoFactorEnabled) {
      try {
        backupLeft = this.open(user.id, user.twoFactorSecret).backup.length;
      } catch {
        /* se avisa al entrar; aquí solo se muestra que está activa */
      }
    }
    return { available, enabled: user.twoFactorEnabled, backupLeft };
  }

  /** Paso 1: con la contraseña, entrega la llave para la app. Todavía no se pide al entrar. */
  async begin(who: Who, password: string, context: SessionContext) {
    const user = await this.load(who.sub);
    if (user.role === UserRole.CUSTOMER || !user.password) {
      throw new BadRequestException('Tu cuenta no puede usar la verificación en dos pasos.');
    }
    if (!isCredentialVaultReady()) {
      throw new ServiceUnavailableException('La verificación en dos pasos no está disponible por ahora.');
    }
    if (user.twoFactorEnabled) throw new ConflictException('La verificación en dos pasos ya está activa.');
    await this.requirePassword(user, password, context);
    const secret = newSecret();
    // Condicionado: una segunda pestaña no puede cambiar la llave de una verificación recién activada.
    const saved = await this.prisma.user.updateMany({
      where: { id: user.id, twoFactorEnabled: false },
      data: { twoFactorSecret: this.seal(user.id, { secret, backup: [], lastStep: 0 }) },
    });
    if (saved.count !== 1) throw new ConflictException('La verificación en dos pasos ya está activa.');
    return { secret, url: otpauthUrl(secret, user.email) };
  }

  /** Paso 2: el primer código demuestra que la app quedó bien. Entrega los códigos de respaldo una sola vez. */
  async enable(who: Who, code: string, context: SessionContext) {
    const user = await this.load(who.sub);
    if (user.twoFactorEnabled) throw new ConflictException('La verificación en dos pasos ya está activa.');
    if (!user.twoFactorSecret) throw new BadRequestException('Empieza de nuevo: falta la llave de la app.');
    await this.assertAttempts(user.id);
    const next = consumeCode(this.open(user.id, user.twoFactorSecret), code);
    if (!next) {
      await this.fail(user, context);
      throw new BadRequestException('El código no es correcto. Revisa que la hora de tu teléfono sea automática.');
    }
    const codes = newBackupCodes();
    const saved = await this.prisma.user.updateMany({
      where: { id: user.id, twoFactorEnabled: false, twoFactorSecret: user.twoFactorSecret },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: this.seal(user.id, { ...next, backup: codes.map(backupHash) }),
      },
    });
    if (saved.count !== 1) throw new ConflictException('Empieza de nuevo: la llave de la app cambió.');
    // Lo que ya estaba abierto entró sin el segundo paso.
    await this.prisma.session.deleteMany({
      where: { userId: user.id, ...(who.sid ? { id: { not: who.sid } } : {}) },
    });
    await this.log('AUTH_TWO_FACTOR_ENABLED', user, context);
    return { backupCodes: codes };
  }

  async disable(who: Who, password: string, code: string, context: SessionContext) {
    const user = await this.load(who.sub);
    if (!user.twoFactorEnabled) return { ok: true };
    await this.requirePassword(user, password, context);
    if (!(await this.consume(user, code))) {
      await this.fail(user, context);
      throw new BadRequestException('El código no es correcto.');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    await this.log('AUTH_TWO_FACTOR_DISABLED', user, context);
    return { ok: true };
  }

  /** Al entrar, con la contraseña ya comprobada. `false`: el código no vale o ya se usó. */
  async consume(user: { id: string; twoFactorSecret: string | null }, code: string): Promise<boolean> {
    let state: TwoFactorState;
    try {
      state = this.open(user.id, user.twoFactorSecret);
    } catch {
      throw new UnauthorizedException({
        message: 'No pudimos revisar tu código. Pide a ExperienceBT una contraseña nueva para tu cuenta.',
        code: 'TWO_FACTOR_BROKEN',
      });
    }
    const next = consumeCode(state, code);
    if (!next) return false;
    // Dos entradas a la vez con el mismo código: solo la primera encuentra el estado que leyó.
    const saved = await this.prisma.user.updateMany({
      where: { id: user.id, twoFactorSecret: user.twoFactorSecret },
      data: { twoFactorSecret: this.seal(user.id, next) },
    });
    return saved.count === 1;
  }

  private async load(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: SELECT });
    if (!user || !user.active) throw new UnauthorizedException('Invalid credentials');
    return user;
  }

  private async requirePassword(
    user: { id: string; password: string | null; organizationId: string | null },
    password: string,
    context: SessionContext,
  ) {
    await this.assertAttempts(user.id);
    // 400 y no 401: con 401 el panel entiende que la sesión venció.
    if (!user.password || !(await bcrypt.compare(password, user.password))) {
      await this.fail(user, context);
      throw new BadRequestException('La contraseña no es correcta.');
    }
  }

  private async assertAttempts(userId: string) {
    const failed = await this.prisma.auditEvent.count({
      where: { userId, action: FAILURE, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } },
    });
    if (failed >= 5) throw new BadRequestException('Demasiados intentos. Espera 15 minutos e intenta de nuevo.');
  }

  private fail(user: { id: string; organizationId: string | null }, context: SessionContext) {
    return this.log(FAILURE, user, context);
  }

  private log(action: string, user: { id: string; organizationId: string | null }, context: SessionContext) {
    return this.audit.log({
      action,
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  private seal(userId: string, state: TwoFactorState): string {
    return sealCredentials(
      { secret: state.secret, backup: state.backup.join(','), lastStep: String(state.lastStep) },
      `2fa:${userId}`,
    );
  }

  private open(userId: string, sealed: string | null): TwoFactorState {
    const raw = openCredentials(sealed ?? '', `2fa:${userId}`);
    return {
      secret: raw.secret ?? '',
      backup: (raw.backup ?? '').split(',').filter(Boolean),
      lastStep: Number(raw.lastStep) || 0,
    };
  }
}
