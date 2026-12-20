import { Body, Controller, Delete, Get, HttpCode, Post, Query, Res, UseGuards, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request as ExpressRequest, Response } from 'express';
import { ACCESS_TOKEN_TTL_SECONDS, AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import {
  assertCsrf,
  clearAuthCookies,
  issueAuthCookies,
  assertOauthState,
  issueOauthState,
  REFRESH_COOKIE,
} from './cookie-security';
import {
  DeleteAccountDto,
  ForgotPasswordDto,
  LoginDto,
  OauthCallbackDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { isNativeClient } from './native-client';
import type { AuthenticatedUser, SessionContext } from './auth.types';
import { randomBytes } from 'crypto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post('login')
  // 30/min por IP: en la sede varios cajeros comparten IP pública. Sigue
  // frenando fuerza bruta (bcrypt + bloqueo por intentos fallidos).
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async login(
    @Body() body: LoginDto,
    @Request() request: ExpressRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body.email, body.password, this.context(request));
    issueAuthCookies(response, result.accessToken, result.refreshToken, result.csrfToken);
    return this.publicResult(result, isNativeClient(request));
  }

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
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

  @Get('oauth/google/start')
  googleStart(@Query('redirect_uri') redirectUri: string, @Res() res: Response) {
    const uri =
      redirectUri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const state = randomBytes(32).toString('base64url');
    issueOauthState(res, state);
    return res.redirect(this.auth.getOauthStartUrl('google', uri, state));
  }

  @Get('oauth/microsoft/start')
  microsoftStart(@Query('redirect_uri') redirectUri: string, @Res() res: Response) {
    const uri =
      redirectUri ||
      process.env.OAUTH_ADMIN_REDIRECT_URI ||
      'http://localhost:3001/login/oauth/callback';
    const state = randomBytes(32).toString('base64url');
    issueOauthState(res, state);
    return res.redirect(this.auth.getOauthStartUrl('microsoft', uri, state));
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 3, ttl: 15 * 60_000 } })
  forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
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
