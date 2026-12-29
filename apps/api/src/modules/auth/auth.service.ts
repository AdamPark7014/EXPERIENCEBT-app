import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { storeUrl } from '../../common/store-url';
import { AuditService } from '../../common/audit.service';
import { LoginProtectionService } from './login-protection.service';
import { TwoFactorService } from './two-factor.service';
import type { SessionContext } from './auth.types';
import { newCsrfToken } from './cookie-security';
import { organizationPermissions } from './effective-permissions';
import type { Permission } from './permissions.decorator';

const BCRYPT_ROUNDS = 12;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_GRACE_MS = 30 * 1000;

/**
 * Vida del access token. Estaba escrito como '15m' en las tres firmas del
 * servicio; el cliente nativo necesita el numero para programar la renovacion,
 * y dos fuentes que digan lo mismo acaban divergiendo.
 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export type OauthProvider = 'google' | 'microsoft';
/** Lo que un proveedor dice de una persona. `email` vacío: Apple no lo mandó (solo sirve una cuenta ya ligada). */
export type OauthIdentity = {
  sub: string;
  email: string;
  firstName: string;
  lastName: string;
  emailVerified: boolean;
};

type OauthProfile = { sub: string; email: string; emailVerified: boolean };
type OauthCandidate = {
  role: UserRole;
  provider: string | null;
  providerId: string | null;
  password: string | null;
} | null;

/**
 * ¿Puede este inicio con Google, Apple o Microsoft entrar a la cuenta que tiene ese correo?
 * - La cuenta ya ligada a esa misma identidad (proveedor + id) entra siempre.
 * - Una cuenta del personal (cualquier rol que no sea comprador) solo entra si ya estaba ligada:
 *   ligarla por primera vez se hace con su contraseña, nunca con un correo que diga otro sistema.
 * - Un comprador se liga solo con un correo verificado por el proveedor (Google o Apple). Microsoft deja
 *   que el dueño de un inquilino escriba cualquier `mail`, así que nunca liga cuentas existentes.
 * - Un correo nuevo crea una cuenta de comprador.
 */
export function oauthLinkDecision(
  provider: OauthProvider | 'apple',
  profile: OauthProfile,
  user: OauthCandidate,
): 'create' | 'login' | 'reject' {
  if (!user) return 'create';
  if (user.provider === provider && user.providerId && user.providerId === profile.sub) return 'login';
  if (user.providerId && user.provider === provider && user.providerId !== profile.sub) return 'reject';
  if (user.role !== UserRole.CUSTOMER) return 'reject';
  return profile.emailVerified ? 'login' : 'reject';
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private notifications: NotificationService,
    private audit: AuditService,
    private loginProtection: LoginProtectionService,
    private twoFactor: TwoFactorService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.password || !user.active) throw new UnauthorizedException('Invalid credentials');
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    return user;
  }

  async login(email: string, password: string, context: SessionContext = {}, code?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const ipAddress = context.ipAddress ?? 'unknown';
    this.loginProtection.assertAllowed(normalizedEmail, ipAddress);
    let user;
    try {
      user = await this.validateUser(normalizedEmail, password);
    } catch (error) {
      this.loginProtection.recordFailure(normalizedEmail, ipAddress);
      await this.audit.log({
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        metadata: { emailHash: this.hash(normalizedEmail) },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw error;
    }
    if (user.twoFactorEnabled) await this.secondStep(user, normalizedEmail, ipAddress, code, context);
    this.loginProtection.recordSuccess(normalizedEmail, ipAddress);
    if (user.password && bcrypt.getRounds(user.password) < BCRYPT_ROUNDS) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { password: await bcrypt.hash(password, BCRYPT_ROUNDS) },
      });
    }
    const session = await this.createSession(user.id, context);
    const permissions = await this.orgPermissionsFor(user.id, user.role);
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      permissions,
      sid: session.id,
    };
    const accessToken = this.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });
    await this.audit.log({
      action: 'AUTH_LOGIN_SUCCEEDED',
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    return {
      accessToken,
      refreshToken: session.token,
      csrfToken: newCsrfToken(),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        organizationId: user.organizationId,
        permissions,
      },
    };
  }

  /** La contraseña ya es correcta: falta el código. Un código malo cuenta como intento fallido; no mandarlo, no. */
  private async secondStep(
    user: { id: string; organizationId: string | null; twoFactorSecret: string | null },
    email: string,
    ipAddress: string,
    code: string | undefined,
    context: SessionContext,
  ) {
    if (!code?.trim()) {
      throw new UnauthorizedException({
        // La app que ya sabe pedirlo se guía por `code`; una versión anterior enseña este texto tal cual.
        message: context.native
          ? 'Tu cuenta tiene verificación en dos pasos. Actualiza la app para escribir tu código, o entra desde el panel.'
          : 'Escribe el código de 6 números de tu app de autenticación.',
        code: 'TWO_FACTOR_REQUIRED',
      });
    }
    if (await this.twoFactor.consume(user, code)) return;
    this.loginProtection.recordFailure(email, ipAddress);
    await this.audit.log({
      action: 'AUTH_LOGIN_CODE_FAILED',
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    throw new UnauthorizedException({
      message: 'El código no es correcto o ya se usó. Espera el siguiente e intenta de nuevo.',
      code: 'TWO_FACTOR_INVALID',
    });
  }

  async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }, context: SessionContext = {}) {
    // Mismo correo con otras mayúsculas era otra cuenta (y el login, que sí normaliza, no la encontraba).
    const email = data.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Email already registered');
    const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        email,
        password: hash,
        firstName: data.firstName,
        lastName: data.lastName,
        role: UserRole.CUSTOMER,
        provider: 'email',
        active: true,
      },
    });
    return this.login(email, data.password, context);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        firstName: true,
        lastName: true,
        role: true,
        organizationId: true,
        password: true,
        accessPolicy: { select: { grants: true, revokes: true } },
        accessRole: { select: { permissions: true } },
      },
    });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      /** Sin contraseña (entró con Google o Apple) la baja de la cuenta no la pide. */
      hasPassword: Boolean(user.password),
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      organizationId: user.organizationId,
      permissions: organizationPermissions(user.role, user.accessPolicy, user.accessRole),
    };
  }

  /** OAuth providers — configure GOOGLE_* / MICROSOFT_* env vars. */
  getOauthStartUrl(provider: 'google' | 'microsoft', redirectUri: string, state: string) {
    this.assertAllowedRedirectUri(redirectUri);
    return this.oauthAuthorizeUrl(provider, redirectUri, state);
  }

  /** Página del proveedor para elegir cuenta. La dirección de regreso la decide el servidor. */
  oauthAuthorizeUrl(provider: OauthProvider, redirectUri: string, state: string): string {
    if (provider === 'google') {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      if (!clientId) throw new UnauthorizedException('GOOGLE_CLIENT_ID not configured');
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'openid email profile');
      u.searchParams.set('access_type', 'online');
      u.searchParams.set('prompt', 'select_account');
      u.searchParams.set('state', state);
      return u.toString();
    }

    const clientId = process.env.MICROSOFT_CLIENT_ID;
    if (!clientId) throw new UnauthorizedException('MICROSOFT_CLIENT_ID not configured');
    const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
    const u = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
    u.searchParams.set('client_id', clientId);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', 'openid email profile User.Read');
    u.searchParams.set('response_mode', 'query');
    u.searchParams.set('state', state);
    return u.toString();
  }

  async loginWithOauth(
    provider: 'google' | 'microsoft',
    code: string,
    redirectUri: string,
    context: SessionContext = {},
  ) {
    this.assertAllowedRedirectUri(redirectUri);
    return this.loginWithIdentity(
      provider,
      await this.oauthIdentity(provider, code, redirectUri),
      context,
    );
  }

  oauthIdentity(provider: OauthProvider, code: string, redirectUri: string): Promise<OauthIdentity> {
    return provider === 'google'
      ? this.exchangeGoogle(code, redirectUri)
      : this.exchangeMicrosoft(code, redirectUri);
  }

  /** Sesión para quien el proveedor ya identificó: entra a su cuenta, la liga o crea una de comprador. */
  async loginWithIdentity(
    provider: OauthProvider | 'apple',
    profile: OauthIdentity,
    context: SessionContext = {},
  ) {
    let user =
      (await this.prisma.user.findFirst({ where: { provider, providerId: profile.sub } })) ??
      (profile.email ? await this.prisma.user.findUnique({ where: { email: profile.email } }) : null);
    if (!user && !profile.email) {
      throw new UnauthorizedException(
        'Tu proveedor no compartió tu correo. Entra con correo y contraseña.',
      );
    }
    const decision = oauthLinkDecision(provider, profile, user);
    if (decision === 'reject') {
      await this.audit.log({
        action: 'AUTH_OAUTH_LINK_REJECTED',
        entityType: 'User',
        entityId: user?.id,
        organizationId: user?.organizationId ?? undefined,
        metadata: { provider, emailHash: this.hash(profile.email) },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new UnauthorizedException(
        'Esta cuenta entra con su correo y contraseña. Inicia sesión así.',
      );
    }
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.email,
          firstName: profile.firstName,
          lastName: profile.lastName,
          role: UserRole.CUSTOMER,
          provider,
          providerId: profile.sub,
          // Microsoft no garantiza que `mail` sea del usuario: solo Google y Apple verifican el correo.
          emailVerified: profile.emailVerified,
          emailVerifiedAt: profile.emailVerified ? new Date() : null,
          active: true,
        },
      });
    } else if (!user.active) {
      throw new UnauthorizedException('Invalid credentials');
    } else {
      // Alguien pudo registrar este correo sin ser suyo. Al llegar su dueño verificado, la contraseña y las
      // sesiones de antes dejan de servir.
      const takeover =
        profile.emailVerified && !user.emailVerified && user.providerId !== profile.sub;
      if (takeover) await this.prisma.session.deleteMany({ where: { userId: user.id } });
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          provider,
          providerId: profile.sub,
          ...(profile.emailVerified && user.email === profile.email
            ? { emailVerified: true, emailVerifiedAt: user.emailVerifiedAt ?? new Date() }
            : {}),
          ...(takeover ? { password: null, passwordResetToken: null, passwordResetAt: null } : {}),
          lastLogin: new Date(),
        },
      });
    }

    const session = await this.createSession(user.id, context);
    const permissions = await this.orgPermissionsFor(user.id, user.role);
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      permissions,
      sid: session.id,
    };
    const accessToken = this.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS });
    await this.audit.log({
      action: 'AUTH_OAUTH_LOGIN_SUCCEEDED',
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
      metadata: { provider },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    return {
      accessToken,
      refreshToken: session.token,
      csrfToken: newCsrfToken(),
      user: {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        organizationId: user.organizationId,
        permissions,
      },
    };
  }

  private async exchangeGoogle(code: string, redirectUri: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET!;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw new UnauthorizedException('Google token exchange failed');
    const tokens = (await tokenRes.json()) as { access_token: string };
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) throw new UnauthorizedException('Google profile failed');
    const p = (await profileRes.json()) as {
      sub: string;
      email: string;
      email_verified?: boolean;
      given_name?: string;
      family_name?: string;
    };
    if (!p.email_verified) throw new UnauthorizedException('Google email is not verified');
    return {
      sub: p.sub,
      email: p.email.toLowerCase(),
      firstName: p.given_name ?? 'Google',
      lastName: p.family_name ?? 'User',
      emailVerified: true,
    };
  }

  private async exchangeMicrosoft(code: string, redirectUri: string) {
    const clientId = process.env.MICROSOFT_CLIENT_ID!;
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET!;
    const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
    const tokenRes = await fetch(
      `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      },
    );
    if (!tokenRes.ok) throw new UnauthorizedException('Microsoft token exchange failed');
    const tokens = (await tokenRes.json()) as { access_token: string };
    const profileRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) throw new UnauthorizedException('Microsoft profile failed');
    const p = (await profileRes.json()) as {
      id: string;
      mail?: string;
      userPrincipalName?: string;
      givenName?: string;
      surname?: string;
    };
    const email = (p.mail || p.userPrincipalName || '').toLowerCase();
    if (!email) throw new UnauthorizedException('Microsoft account has no email');
    return {
      sub: p.id,
      email,
      firstName: p.givenName ?? 'Microsoft',
      lastName: p.surname ?? 'User',
      // `mail` y `userPrincipalName` los escribe el dueño del inquilino de Microsoft: no prueban el correo.
      emailVerified: false,
    };
  }

  /**
   * La tienda desde la que se pide el cambio, para que el enlace vuelva a ella y no a la de otro cliente.
   * El origen lo manda el navegador: solo cuenta si es de una tienda registrada.
   */
  private async tiendaDeOrigen(origen?: string): Promise<string> {
    let host = '';
    try {
      host = origen ? new URL(origen).hostname.toLowerCase() : '';
    } catch {
      /* origen inválido: la tienda de siempre */
    }
    if (!host) return storeUrl(null);
    const root = process.env.EVENT_ROOT_DOMAIN?.trim().toLowerCase();
    const sub = root && host.endsWith(`.${root}`) ? host.slice(0, -root.length - 1) : '';
    const tienda = await this.prisma.tenantTheme.findFirst({
      where: sub ? { OR: [{ customDomain: host }, { subdomain: sub }] } : { customDomain: host },
      select: { subdomain: true, customDomain: true },
    });
    return storeUrl(tienda);
  }

  async forgotPassword(email: string, origen?: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // Always return ok to avoid email enumeration
    if (!user?.password) {
      return { ok: true, message: 'Si el correo existe, enviamos instrucciones.' };
    }

    const raw = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(raw).digest('hex');
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: hash,
        passwordResetAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const webUrl = await this.tiendaDeOrigen(origen);
    const resetUrl = `${webUrl}/login/reset?token=${raw}&email=${encodeURIComponent(user.email)}`;

    await this.notifications.enqueueEmail({
      to: user.email,
      subject: 'Restablecer contraseña de ExperienceBT',
      template: 'password-reset',
      data: { resetUrl, firstName: user.firstName },
    });

    return {
      ok: true,
      message: 'Si el correo existe, enviamos instrucciones.',
      // Dev helper when SMTP missing
      ...(process.env.NODE_ENV !== 'production' ? { devResetUrl: resetUrl } : {}),
    };
  }

  async resetPassword(token: string, email: string, newPassword: string) {
    if (!newPassword || newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    const hash = createHash('sha256').update(token).digest('hex');
    const user = await this.prisma.user.findFirst({
      where: {
        email: email.toLowerCase(),
        passwordResetToken: hash,
        passwordResetAt: { gt: new Date() },
      },
    });
    if (!user) throw new BadRequestException('Invalid or expired reset token');

    const password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          password,
          passwordResetToken: null,
          passwordResetAt: null,
          // El enlace llegó a ese buzón: quien lo abrió es dueño del correo.
          ...(user.emailVerified ? {} : { emailVerified: true, emailVerifiedAt: new Date() }),
        },
      }),
      this.prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
    await this.audit.log({
      action: 'AUTH_PASSWORD_RESET',
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
    });

    return { ok: true, message: 'Contraseña actualizada. Ya puedes iniciar sesión.' };
  }

  /**
   * Gracia de renovación: durante 30 s, el token recién rotado vuelve a dar el mismo par nuevo en lugar de contarse como
   * robo. Dos pestañas (o un reintento de red) que renuevan casi a la vez ya no cierran todas las sesiones del usuario.
   */
  private readonly refreshGrace = new Map<string, { expiresAt: number; result: Awaited<ReturnType<AuthService['refreshOnce']>> }>();

  async refresh(rawToken: string, context: SessionContext = {}) {
    const key = this.hash(rawToken);
    const now = Date.now();
    for (const [k, v] of this.refreshGrace) if (v.expiresAt <= now) this.refreshGrace.delete(k);
    const cached = this.refreshGrace.get(key);
    if (cached) return cached.result;
    try {
      const result = await this.refreshOnce(rawToken, context);
      this.refreshGrace.set(key, { expiresAt: now + REFRESH_GRACE_MS, result });
      return result;
    } catch (error) {
      // Una renovación paralela con el mismo token pudo ganar la carrera un instante antes.
      const raced = this.refreshGrace.get(key);
      if (raced) return raced.result;
      throw error;
    }
  }

  private async refreshOnce(rawToken: string, context: SessionContext = {}) {
    const [sessionId] = rawToken.split('.');
    if (!sessionId) throw new UnauthorizedException('Invalid refresh token');
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active) {
      if (session) await this.prisma.session.delete({ where: { id: session.id } });
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (!this.safeHashMatch(rawToken, session.token)) {
      if (this.refreshGrace.has(this.hash(rawToken))) throw new UnauthorizedException('Refresh token rotated');
      await this.prisma.session.deleteMany({ where: { userId: session.userId } });
      await this.audit.log({
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        entityType: 'Session',
        entityId: session.id,
        organizationId: session.user.organizationId ?? undefined,
        userId: session.userId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    const nextRawToken = `${session.id}.${randomBytes(48).toString('base64url')}`;
    const rotated = await this.prisma.session.updateMany({
      where: { id: session.id, token: session.token },
      data: {
        token: this.hash(nextRawToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
    });
    if (rotated.count !== 1) {
      // Otra renovación con este mismo token acaba de rotarlo: se le deja contestar con la gracia, sin cerrar sesiones.
      await new Promise((resolve) => setTimeout(resolve, 150));
      throw new UnauthorizedException('Refresh token rotated');
    }
    const user = session.user;
    const permissions = await this.orgPermissionsFor(user.id, user.role);
    return {
      accessToken: this.jwt.sign(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId,
          permissions,
          sid: session.id,
        },
        { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
      ),
      refreshToken: nextRawToken,
      csrfToken: newCsrfToken(),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        organizationId: user.organizationId,
        permissions,
      },
    };
  }

  async logout(rawToken: string | undefined, userId: string | undefined, context: SessionContext) {
    if (rawToken) {
      const [sessionId] = rawToken.split('.');
      if (sessionId) {
        const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
        if (session && this.safeHashMatch(rawToken, session.token)) {
          userId = session.userId;
          await this.prisma.session.delete({ where: { id: sessionId } });
        } else if (session) {
          await this.prisma.session.deleteMany({ where: { userId: session.userId } });
        }
      }
    }
    await this.audit.log({
      action: 'AUTH_LOGOUT',
      entityType: 'Session',
      userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    return { ok: true };
  }

  /**
   * Baja de la cuenta del comprador (App Store 5.1.1(v)).
   *
   * No se borra la fila: las órdenes son registro contable y siguen apuntando a
   * ella. Se anonimiza (correo, nombre, teléfono, foto), se quita toda forma de
   * entrar (contraseña, proveedor, 2FA, sesiones) y se desactiva. El correo
   * queda libre para crear otra cuenta. El personal de un cliente no se da de
   * baja solo: lo quita su organización desde el panel.
   */
  /** Cambia la propia contraseña con la sesión abierta. Esta sesión sigue; las demás se cierran. */
  async changePassword(
    who: { sub: string; sid?: string },
    current: string,
    next: string,
    context: SessionContext,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: who.sub },
      select: { id: true, password: true, active: true, organizationId: true },
    });
    if (!user || !user.active) throw new UnauthorizedException('Invalid credentials');
    if (!user.password) {
      throw new BadRequestException('Tu cuenta entra con Google, Microsoft o Apple: no tiene contraseña que cambiar.');
    }
    // Una sesión abierta en un equipo ajeno no debe servir para adivinar la contraseña a base de intentos.
    const failed = await this.prisma.auditEvent.count({
      where: {
        userId: user.id,
        action: 'AUTH_PASSWORD_CHANGE_FAILED',
        createdAt: { gte: new Date(Date.now() - 15 * 60_000) },
      },
    });
    if (failed >= 5) {
      throw new BadRequestException('Demasiados intentos. Espera 15 minutos o usa «¿Olvidaste tu contraseña?».');
    }
    const audit = {
      entityType: 'User',
      entityId: user.id,
      organizationId: user.organizationId ?? undefined,
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    };
    // 400 y no 401: con 401 el panel entiende que la sesión venció y saca a la persona.
    if (!(await bcrypt.compare(current, user.password))) {
      await this.audit.log({ ...audit, action: 'AUTH_PASSWORD_CHANGE_FAILED' });
      throw new BadRequestException('La contraseña actual no es correcta.');
    }
    if (current === next) throw new BadRequestException('La contraseña nueva debe ser distinta de la actual.');

    const password = await bcrypt.hash(next, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { password, passwordResetToken: null, passwordResetAt: null },
      }),
      this.prisma.session.deleteMany({
        where: { userId: user.id, ...(who.sid ? { id: { not: who.sid } } : {}) },
      }),
      // La copia guardada de una estación ya no abriría la cuenta.
      this.prisma.stationCredential.deleteMany({ where: { userId: user.id } }),
    ]);
    await this.audit.log({ ...audit, action: 'AUTH_PASSWORD_CHANGED' });
    return { ok: true };
  }

  async deleteAccount(userId: string, password: string | undefined, context: SessionContext) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, organizationId: true, password: true, active: true },
    });
    if (!user || !user.active) throw new UnauthorizedException('Invalid credentials');
    if (user.role !== UserRole.CUSTOMER || user.organizationId) {
      throw new ForbiddenException(
        'Las cuentas del personal se dan de baja desde el panel de su organización.',
      );
    }
    if (user.password) {
      const ok = password ? await bcrypt.compare(password, user.password) : false;
      if (!ok) throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: deletedAccountData(user.id),
      }),
      this.prisma.session.deleteMany({ where: { userId: user.id } }),
      this.prisma.cart.deleteMany({ where: { userId: user.id } }),
      this.prisma.wishlist.deleteMany({ where: { userId: user.id } }),
    ]);
    await this.audit.log({
      action: 'AUTH_ACCOUNT_DELETED',
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    return { ok: true, message: 'Tu cuenta quedó eliminada.' };
  }

  async revokeAllSessions(userId: string, context: SessionContext) {
    const result = await this.prisma.session.deleteMany({ where: { userId } });
    await this.audit.log({
      action: 'AUTH_ALL_SESSIONS_REVOKED',
      entityType: 'User',
      entityId: userId,
      userId,
      metadata: { revokedCount: result.count },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    return { ok: true, revokedCount: result.count };
  }

  private async createSession(
    userId: string,
    context: SessionContext,
  ): Promise<{ id: string; token: string }> {
    const id = randomBytes(16).toString('hex');
    const rawToken = `${id}.${randomBytes(48).toString('base64url')}`;
    await this.prisma.session.create({
      data: {
        id,
        userId,
        token: this.hash(rawToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
    });
    return { id, token: rawToken };
  }

  /** Org-level effective permissions (login / me / refresh have no event context). */
  private async orgPermissionsFor(userId: string, role: UserRole): Promise<Permission[]> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        accessPolicy: { select: { grants: true, revokes: true } },
        accessRole: { select: { permissions: true } },
      },
    });
    return organizationPermissions(role, row?.accessPolicy, row?.accessRole);
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private safeHashMatch(rawToken: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hash(rawToken), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  private assertAllowedRedirectUri(redirectUri: string): void {
    let parsed: URL;
    try {
      parsed = new URL(redirectUri);
    } catch {
      throw new BadRequestException('Invalid OAuth redirect URI');
    }
    const configured = (process.env.OAUTH_ALLOWED_REDIRECT_URIS ?? process.env.OAUTH_ADMIN_REDIRECT_URI ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const developmentDefault =
      process.env.NODE_ENV !== 'production'
        ? ['http://localhost:3001/login/oauth/callback']
        : [];
    if (![...configured, ...developmentDefault].includes(parsed.toString())) {
      throw new BadRequestException('OAuth redirect URI is not allowed');
    }
  }
}



/** Datos con los que queda una cuenta dada de baja: sin datos personales ni forma de entrar. */
export function deletedAccountData(userId: string) {
  return {
    email: `baja-${userId}@cuentas-eliminadas.invalid`,
    emailVerified: false,
    emailVerifiedAt: null,
    firstName: 'Cuenta',
    lastName: 'eliminada',
    phone: null,
    profileImage: null,
    password: null,
    passwordResetToken: null,
    passwordResetAt: null,
    provider: null,
    providerId: null,
    twoFactorEnabled: false,
    twoFactorSecret: null,
    active: false,
  };
}
