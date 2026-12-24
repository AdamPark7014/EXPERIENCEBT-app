import { BadRequestException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isExperienceSurfaceOrigin } from '@boletera/shared';
import { createHash, createPublicKey, randomBytes, timingSafeEqual, type JsonWebKey } from 'crypto';
import { RedisService } from '../../common/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, type OauthIdentity, type OauthProvider } from './auth.service';
import type { SessionContext } from './auth.types';

const STATE_TTL_SECONDS = 10 * 60;
const TICKET_TTL_SECONDS = 2 * 60;
const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';
const APPLE_KEYS_TTL_MS = 60 * 60 * 1000;
const DEFAULT_APP_IDS = ['mx.experiencebt.boletos', 'mx.experiencebt.app', 'mx.experiencebt.boletos.feria'];
const TAKE_TICKET =
  "local v = redis.call('GET', KEYS[1]) if v then redis.call('DEL', KEYS[1]) end return v";

/** Motivos que viajan en `?error=` al volver a la tienda o a la app. */
export type OauthReturnError = 'no_disponible' | 'cancelado' | 'fallo';

type OauthState = { purpose: 'oauth'; provider: OauthProvider; returnTo: string; challenge: string };
type OauthTicket = { provider: OauthProvider; identity: OauthIdentity; challenge: string };

const list = (raw: string | undefined): string[] =>
  (raw ?? '').split(',').map((v) => v.trim()).filter(Boolean);

export const challengeOf = (verifier: string): string =>
  createHash('sha256').update(verifier).digest('base64url');

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Entrar con Google (y Microsoft) desde cualquier tienda o app con UN solo regreso registrado.
 *
 * Google exige la dirección de regreso exacta y cada cliente tiene su propio dominio, así que el proveedor vuelve
 * siempre a la API (`OAUTH_PUBLIC_API_URL`) y ella manda a la persona de vuelta a su tienda o a su app con un boleto
 * de un solo uso. Ese boleto solo lo cambia por una sesión quien empezó: el que tiene el `verifier` (PKCE), que en el
 * navegador vive en una cookie `HttpOnly` del dominio de la tienda y en la app en su memoria.
 */
@Injectable()
export class OauthFlowService {
  private appleKeys: { at: number; keys: Array<JsonWebKey & { kid?: string }> } | null = null;

  constructor(
    private readonly auth: AuthService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  /** Accesos con sus llaves puestas: la tienda y las apps solo dibujan estos. */
  providers(): { google: boolean; microsoft: boolean; apple: boolean } {
    const base = Boolean(this.publicApi());
    return {
      google: base && Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      microsoft: base && Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
      apple: list(process.env.APPLE_AUDIENCES).length > 0,
    };
  }

  /** A dónde mandar a la persona para que elija su cuenta; sin llaves, de regreso con el motivo. */
  async start(provider: OauthProvider, returnTo: string, challenge: string): Promise<string> {
    const target = await this.assertReturnTo(returnTo);
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) throw new BadRequestException('code_challenge inválido');
    if (!this.providers()[provider]) return this.back(target, { error: 'no_disponible' });
    const payload: OauthState & { nonce: string } = {
      purpose: 'oauth',
      provider,
      returnTo: target,
      challenge,
      nonce: randomBytes(16).toString('base64url'),
    };
    const state = this.jwt.sign(payload, { expiresIn: STATE_TTL_SECONDS });
    return this.auth.oauthAuthorizeUrl(provider, this.redirectUri(provider), state);
  }

  /** Regreso del proveedor. Devuelve la dirección de la tienda o de la app con el boleto o el motivo. */
  async finish(
    provider: OauthProvider,
    query: { code?: string; state?: string; error?: string },
  ): Promise<string> {
    const state = this.readState(provider, query.state);
    if (query.error || !query.code) {
      return this.back(state.returnTo, { error: query.error === 'access_denied' ? 'cancelado' : 'fallo' });
    }
    try {
      const identity = await this.auth.oauthIdentity(provider, query.code, this.redirectUri(provider));
      const raw = randomBytes(32).toString('base64url');
      const ticket: OauthTicket = { provider, identity, challenge: state.challenge };
      const saved = await this.redis.setHold(this.ticketKey(raw), JSON.stringify(ticket), TICKET_TTL_SECONDS);
      return this.back(state.returnTo, saved ? { ticket: raw } : { error: 'fallo' });
    } catch {
      return this.back(state.returnTo, { error: 'fallo' });
    }
  }

  /** Cambia el boleto por una sesión. Se gasta al primer intento, aunque el `verifier` no coincida. */
  async exchange(rawTicket: string, verifier: string | undefined, context: SessionContext) {
    const stored = await this.redis.eval(TAKE_TICKET, [this.ticketKey(rawTicket)], []);
    if (typeof stored !== 'string') throw new UnauthorizedException('Tu acceso venció. Vuelve a intentarlo.');
    const ticket = JSON.parse(stored) as OauthTicket;
    if (!verifier || !sameText(challengeOf(verifier), ticket.challenge)) {
      throw new UnauthorizedException('Tu acceso venció. Vuelve a intentarlo.');
    }
    return this.auth.loginWithIdentity(ticket.provider, ticket.identity, context);
  }

  /** «Iniciar sesión con Apple» del iPhone: el token lo firma Apple para el id de nuestra app y este intento. */
  async loginWithApple(
    input: { identityToken: string; nonce: string; firstName?: string; lastName?: string },
    context: SessionContext,
  ) {
    const audiences = list(process.env.APPLE_AUDIENCES);
    if (!audiences.length) throw new ServiceUnavailableException('El acceso con Apple no está disponible.');
    const claims = await this.verifyApple(input.identityToken, audiences);
    const nonce = createHash('sha256').update(input.nonce).digest('hex');
    const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';
    const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (
      typeof claims.nonce !== 'string' ||
      !sameText(claims.nonce, nonce) ||
      !claims.sub ||
      (email && !verified)
    ) {
      throw this.appleRejected();
    }
    return this.auth.loginWithIdentity(
      'apple',
      {
        sub: claims.sub,
        email,
        emailVerified: Boolean(email),
        firstName: input.firstName?.trim() || 'Comprador',
        lastName: input.lastName?.trim() || '-',
      },
      context,
    );
  }

  private appleRejected() {
    return new UnauthorizedException('No pudimos confirmar tu cuenta de Apple.');
  }

  private async verifyApple(
    token: string,
    audiences: string[],
  ): Promise<Record<string, unknown> & { sub?: string }> {
    const decoded = this.jwt.decode(token, { complete: true }) as
      | { header?: { kid?: string; alg?: string } }
      | null;
    const kid = decoded?.header?.kid;
    if (!kid || decoded?.header?.alg !== 'RS256') throw this.appleRejected();
    const jwk = await this.appleKey(kid);
    if (!jwk) throw this.appleRejected();
    try {
      const publicKey = createPublicKey({ key: jwk, format: 'jwk' })
        .export({ type: 'spki', format: 'pem' })
        .toString();
      return await this.jwt.verifyAsync(token, {
        secret: publicKey,
        algorithms: ['RS256'],
        issuer: APPLE_ISSUER,
        audience: audiences as [string, ...string[]],
      });
    } catch {
      throw this.appleRejected();
    }
  }

  private async appleKey(kid: string): Promise<JsonWebKey | null> {
    const cached = this.appleKeys;
    const hit = cached?.keys.find((k) => k.kid === kid);
    if (cached && hit && Date.now() - cached.at < APPLE_KEYS_TTL_MS) return hit;
    const res = await fetch(APPLE_KEYS_URL, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
    if (!res?.ok) return hit ?? null;
    const body = (await res.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
    this.appleKeys = { at: Date.now(), keys: body.keys ?? [] };
    return this.appleKeys.keys.find((k) => k.kid === kid) ?? null;
  }

  private readState(provider: OauthProvider, raw: string | undefined): OauthState {
    try {
      const state = this.jwt.verify<OauthState>(raw ?? '');
      if (state.purpose === 'oauth' && state.provider === provider) return state;
    } catch {
      // Vencido o ajeno: se responde igual.
    }
    throw new BadRequestException('Este acceso venció. Regresa a la tienda o a la app e inténtalo otra vez.');
  }

  /**
   * Solo se vuelve a una tienda nuestra (subdominio de la plataforma o dominio propio dado de alta) en su página de
   * Entrar, o al esquema de una de nuestras apps. Cualquier otra dirección se llevaría el boleto a un tercero.
   */
  private async assertReturnTo(raw: string): Promise<string> {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new BadRequestException('Dirección de regreso inválida');
    }
    const appIds = [...DEFAULT_APP_IDS, ...list(process.env.OAUTH_APP_IDS)];
    if (appIds.includes(url.protocol.slice(0, -1)) && url.host === 'cuenta') {
      return `${url.protocol}//cuenta`;
    }
    const local =
      process.env.NODE_ENV !== 'production' && /^([a-z0-9-]+\.)*localhost$/.test(url.hostname);
    const web = url.protocol === 'https:' || (local && url.protocol === 'http:');
    if (web && !url.username && url.pathname === '/login' && (local || (await this.isOurHost(url)))) {
      const clean = new URL(`${url.origin}/login`);
      const next = url.searchParams.get('next');
      if (next) clean.searchParams.set('next', next);
      return clean.toString();
    }
    throw new BadRequestException('Dirección de regreso no permitida');
  }

  private async isOurHost(url: URL): Promise<boolean> {
    if (url.port) return false;
    if (isExperienceSurfaceOrigin(url.origin)) return true;
    const apex = url.hostname.replace(/^www\./, '');
    const theme = await this.prisma.tenantTheme.findFirst({
      where: { customDomain: apex },
      select: { id: true },
    });
    return Boolean(theme);
  }

  private back(returnTo: string, params: { ticket: string } | { error: OauthReturnError }): string {
    const url = new URL(returnTo);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url.toString();
  }

  private publicApi(): string | null {
    return process.env.OAUTH_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || null;
  }

  private redirectUri(provider: OauthProvider): string {
    return `${this.publicApi()}/auth/oauth/${provider}/return`;
  }

  private ticketKey(raw: string): string {
    return `oauth:ticket:${createHash('sha256').update(raw).digest('hex')}`;
  }
}
