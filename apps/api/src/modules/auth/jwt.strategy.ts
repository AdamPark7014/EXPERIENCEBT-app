import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { requireJwtSecret } from './jwt-secret';
import { ACCESS_COOKIE } from './cookie-security';
import type { AuthenticatedUser } from './auth.types';
import { loadAuthenticatedUser } from './load-authenticated-user';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => {
          const bearer = ExtractJwt.fromAuthHeaderAsBearerToken()(request);
          if (bearer) {
            request.authSource = 'bearer';
            return bearer;
          }
          const cookie = request.cookies?.[ACCESS_COOKIE];
          if (cookie) request.authSource = 'cookie';
          return cookie ?? null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: requireJwtSecret(),
      passReqToCallback: true,
    });
  }

  async validate(
    request: Request,
    payload: Omit<AuthenticatedUser, 'authSource'>,
  ): Promise<AuthenticatedUser> {
    const user = await loadAuthenticatedUser(this.prisma, request, payload);
    if (!user) throw new UnauthorizedException();
    return user;
  }
}


