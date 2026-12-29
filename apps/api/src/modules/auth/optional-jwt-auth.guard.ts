import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_COOKIE, assertCsrf } from './cookie-security';
import type { AuthenticatedUser } from './auth.types';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { loadAuthenticatedUser } from './load-authenticated-user';

/**
 * Sesión opcional (compra, apartados, boletos). Si viene un token, se valida
 * igual que en `JwtAuthGuard`: firma, usuario activo, sesión viva y rol y
 * organización leídos de la base, nunca del token. Antes se confiaba en el
 * rol escrito en el token: alguien dado de baja o que ya cerró sesión seguía
 * contando como personal (efectivo, cortesía, taquilla) hasta que caducaba.
 * Un token que ya no vale deja la petición como anónima.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const cookie = req.cookies?.[ACCESS_COOKIE];
    const token = bearer ?? cookie;
    req.user = undefined;
    if (!token) return true;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown; sid?: unknown }>(token);
      req.authSource = bearer ? 'bearer' : 'cookie';
      req.user = (await loadAuthenticatedUser(this.prisma, req, payload)) ?? undefined;
    } catch {
      req.user = undefined;
    }
    if (
      req.user &&
      req.authSource === 'cookie' &&
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method)
    ) {
      // La tienda aparta y compra sin mandar esta prueba: con 403, quien acababa de entrar a su cuenta no podía comprar.
      // Sin ella la cookie no identifica a nadie, y la compra sigue como la de cualquier visitante.
      try {
        assertCsrf(req);
      } catch {
        req.user = undefined;
      }
    }
    return true;
  }
}
