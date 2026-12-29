import { Body, Controller, Delete, Get, HttpCode, Post, Query, Res, UseGuards, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request as ExpressRequest, Response } from 'express';
import { ACCESS_TOKEN_TTL_SECONDS, AuthService, type OauthProvider } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import {
  assertCsrf,
  clearAuthCookies,
  issueAuthCookies,
  assertOauthState,
  issueOauthState,
  issueOauthVerifier,
  clearOauthVerifier,
  OAUTH_VERIFIER_COOKIE,
  REFRESH_COOKIE,
} from './cookie-security';
import {
  AppleLoginDto,
  ChangePasswordDto,
  DeleteAccountDto,
  ForgotPasswordDto,
  LoginDto,
  OauthCallbackDto,
  OauthExchangeDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  TwoFactorCodeDto,
  TwoFactorDisableDto,
  TwoFactorPasswordDto,
} from './auth.dto';
import { TwoFactorService } from './two-factor.service';
import { isNativeClient } from './native-client';
import type { AuthenticatedUser, SessionContext } from './auth.types';
import { randomBytes } from 'crypto';
import { challengeOf, OauthFlowService } from './oauth-flow.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private oauth: OauthFlowService,
    private twoFactor: TwoFactorService,
  ) {}

  @Post('login')
  // 60/min por IP: en la sede varios cajeros comparten IP pública. Sigue
  // frenando fuerza bruta (bcrypt + bloqueo por intentos fallidos).
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async login(
    @Body() body: LoginDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body.email, body.password, { ...this.context(request), native: isNativeClient(request) }, body.code);
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Post('register')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async register(
    @Body() body: RegisterDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.register(body, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  me(@Request() req: { user: { sub: string } }) {
    return this.auth.me(req.user.sub);
  }

  /**
   * Baja de la cuenta desde la app o la web. Pide la contraseña si la cuenta
   * tiene una. Con sesión de navegador exige además el CSRF.
   */
  @Delete('me')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  async deleteMe(
    @Body() body: DeleteAccountDto,
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    const result = await this.auth.deleteAccount(
      request.user.sub,
      body?.password,
      this.context(request),
    );
    clearAuthCookies(response);
    return result;
  }

  /** Accesos externos que de verdad funcionan en este servidor. */
  @Get('oauth/providers')
  oauthProviders() {
    return this.oauth.providers();
  }

  /** Regreso único de los proveedores: manda a la tienda o a la app con un boleto de un solo uso. */
  @Get('oauth/google/return')
  googleReturn(@Query() query: Record<string, unknown>, @Res() res: Response) {
    return this.providerReturn('google', query, res);
  }

  @Get('oauth/microsoft/return')
  microsoftReturn(@Query() query: Record<string, unknown>, @Res() res: Response) {
    return this.providerReturn('microsoft', query, res);
  }

  /** Cambia el boleto por la sesión. El navegador trae su `verifier` en la cookie; la app, en el cuerpo. */
  @Post('oauth/exchange')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async oauthExchange(
    @Body() body: OauthExchangeDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const verifier = body.verifier ?? request.cookies?.[OAUTH_VERIFIER_COOKIE];
    clearOauthVerifier(response);
    const result = await this.oauth.exchange(body.ticket, verifier, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  /** «Iniciar sesión con Apple» del iPhone. */
  @Post('oauth/apple/native')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async appleNative(
    @Body() body: AppleLoginDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.oauth.loginWithApple(body, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Get('oauth/google/start')
  googleStart(
    @Query('redirect_uri') redirectUri: string,
    @Query('return_to') returnTo: string | undefined,
    @Query('code_challenge') challenge: string | undefined,
    @Res() res: Response,
  ) {
    if (returnTo) return this.startFlow('google', returnTo, challenge, res);
    const uri =
      redirectUri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const state = randomBytes(32).toString('base64url');
    issueOauthState(res, state);
    return res.redirect(this.auth.getOauthStartUrl('google', uri, state));
  }

  @Get('oauth/microsoft/start')
  microsoftStart(
    @Query('redirect_uri') redirectUri: string,
    @Query('return_to') returnTo: string | undefined,
    @Query('code_challenge') challenge: string | undefined,
    @Res() res: Response,
  ) {
    if (returnTo) return this.startFlow('microsoft', returnTo, challenge, res);
    const uri =
      redirectUri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const state = randomBytes(32).toString('base64url');
    issueOauthState(res, state);
    return res.redirect(this.auth.getOauthStartUrl('microsoft', uri, state));
  }

  @Post('forgot-password')
  // Por correo son 3 (AntiAbuseInterceptor); por IP caben más, porque un wifi o una red celular la comparten.
  @Throttle({ default: { limit: 15, ttl: 15 * 60_000 } })
  forgotPassword(@Body() body: ForgotPasswordDto, @Request() req: ExpressRequest) {
    return this.auth.forgotPassword(body.email, req.headers.origin);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 15, ttl: 15 * 60_000 } })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.auth.resetPassword(body.token, body.email, body.password);
  }

  @Post('oauth/google/callback')
  async googleCallback(
    @Body() body: OauthCallbackDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertOauthState(request, body.state);
    const uri =
      body.redirect_uri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const result = await this.auth.loginWithOauth('google', body.code, uri, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Post('oauth/microsoft/callback')
  async microsoftCallback(
    @Body() body: OauthCallbackDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertOauthState(request, body.state);
    const uri =
      body.redirect_uri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const result = await this.auth.loginWithOauth(
      'microsoft',
      body.code,
      uri,
      this.context(request),
    );
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Post('refresh')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async refresh(
    @Body() body: RefreshDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    // El CSRF existe para el caso en que el navegador adjunta la cookie solo.
    // Si el token viene explicito en el body, quien llama ya lo conoce, que es
    // exactamente lo que el CSRF prueba: exigirlo ahi no anade nada y deja al
    // cliente nativo sin salida.
    const bodyToken = body?.refreshToken;
    if (!bodyToken) assertCsrf(request);
    const token = bodyToken ?? request.cookies?.[REFRESH_COOKIE];
    if (!token) return this.auth.refresh('', this.context(request));
    const result = await this.auth.refresh(token, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Post('logout')
  async logout(
    @Body() body: RefreshDto,
    @Request() request: ExpressRequest & { user?: AuthenticatedUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    // El cliente nativo no tiene cookie: manda su refresh en el cuerpo para que
    // la sesión quede revocada en el servidor y no solo borrada en el teléfono.
    // Como en /refresh, quien lo manda en el cuerpo ya lo conoce: sin CSRF.
    const bodyToken = body?.refreshToken;
    if (!bodyToken && request.cookies?.[REFRESH_COOKIE]) assertCsrf(request);
    const result = await this.auth.logout(
      bodyToken ?? request.cookies?.[REFRESH_COOKIE],
      request.user?.sub,
      this.context(request),
    );
    clearAuthCookies(response);
    return result;
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000 } })
  changePassword(
    @Body() body: ChangePasswordDto,
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    return this.auth.changePassword(request.user, body.current, body.password, this.context(request));
  }

  /** Verificación en dos pasos de la propia cuenta. */
  @Get('two-factor')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  twoFactorStatus(@Request() request: ExpressRequest & { user: AuthenticatedUser }) {
    return this.twoFactor.status(request.user.sub);
  }

  @Post('two-factor/begin')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000 } })
  twoFactorBegin(
    @Body() body: TwoFactorPasswordDto,
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    return this.twoFactor.begin(request.user, body.password, this.context(request));
  }

  @Post('two-factor/enable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000 } })
  twoFactorEnable(
    @Body() body: TwoFactorCodeDto,
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    return this.twoFactor.enable(request.user, body.code, this.context(request));
  }

  @Post('two-factor/disable')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000 } })
  twoFactorDisable(
    @Body() body: TwoFactorDisableDto,
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    return this.twoFactor.disable(request.user, body.password, body.code, this.context(request));
  }

  @Post('sessions/revoke-all')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async revokeAll(
    @Request() request: ExpressRequest & { user: AuthenticatedUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    if (request.user.authSource === 'cookie') assertCsrf(request);
    const result = await this.auth.revokeAllSessions(request.user.sub, this.context(request));
    clearAuthCookies(response);
    return result;
  }

  /** La app manda su `code_challenge`; al navegador se le guarda el `verifier` en una cookie de su dominio. */
  private async startFlow(
    provider: OauthProvider,
    returnTo: string,
    challenge: string | undefined,
    res: Response,
  ) {
    let proof = challenge;
    if (!proof) {
      const verifier = randomBytes(32).toString('base64url');
      issueOauthVerifier(res, verifier);
      proof = challengeOf(verifier);
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(await this.oauth.start(provider, String(returnTo), String(proof)));
  }

  private async providerReturn(
    provider: OauthProvider,
    query: Record<string, unknown>,
    res: Response,
  ) {
    const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.redirect(
      await this.oauth.finish(provider, {
        code: text(query.code),
        state: text(query.state),
        error: text(query.error),
      }),
    );
  }

  private context(request: ExpressRequest): SessionContext {
    const userAgent = request.headers['user-agent'];
    return {
      ipAddress: request.ip ?? request.socket.remoteAddress,
      userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 512) : undefined,
    };
  }

  /**
   * Lo que sale por el body.
   *
   * El navegador recibe solo el access token: su refresh vive en la cookie
   * `HttpOnly`, que es donde tiene que estar para que un XSS no se lo lleve.
   * El cliente nativo no tiene ese mecanismo —ni la superficie de ataque que lo
   * justifica— asi que recibe tambien el refresh y la caducidad, y renueva
   * mandandolo de vuelta. Sin esto la app se desconecta cada 15 minutos.
   */
  private publicResult<T extends { accessToken: string; refreshToken?: string; user: unknown }>(
    result: T,
    native: boolean,
  ) {
    const base = { accessToken: result.accessToken, user: result.user };
    if (!native) return base;
    return {
      ...base,
      refreshToken: result.refreshToken,
      /** Segundos de vida del access token. Debe seguir a `expiresIn` de auth.service. */
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }
}
