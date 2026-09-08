import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { assertCsrf } from './cookie-security';
import { EventScopeGuard } from './event-scope.guard';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly eventScope: EventScopeGuard) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const activated = await super.canActivate(context);
    const request = context.switchToHttp().getRequest<Request>();
    if (
      activated &&
      request.authSource === 'cookie' &&
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
    ) {
      assertCsrf(request);
    }
    // El alcance por evento se comprueba aqui y no como guard global: un
    // APP_GUARD corre antes que este y todavia no tendria `request.user`.
    // Colgarlo del guard de sesion cubre todas las rutas protegidas de golpe.
    if (activated) await this.eventScope.canActivate(context);
    return Boolean(activated);
  }
}
