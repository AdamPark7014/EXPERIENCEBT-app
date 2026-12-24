import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { from, type Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { PrismaService } from '../modules/prisma/prisma.service';
import type { AuthenticatedUser } from '../modules/auth/auth.types';
import { TenantContextService } from './tenant-context.service';

interface TenantRequest {
  user?: AuthenticatedUser;
  path?: string;
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}

@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<TenantRequest>();
    const user = request.user;
    const privileged = user?.role === 'SUPER_ADMIN';
    // Personal sin organización: varios servicios tratan «sin organización y sin privilegio»
    // como visitante público y no filtran por cliente. Un rol del personal siempre trae la suya
    // (solo SUPER_ADMIN va sin ella); si falta, no se le deja pasar como si fuera de todos.
    if (user && !privileged && user.role !== 'CUSTOMER' && !user.organizationId) {
      throw new ForbiddenException('Tu cuenta del personal no tiene organización asignada.');
    }
    const requestedOrganizations = this.requestedOrganizations(request);
    if (
      user &&
      !privileged &&
      requestedOrganizations.some((organizationId) => organizationId !== user.organizationId)
    ) {
      throw new ForbiddenException('Organization access denied');
    }
    if (privileged && requestedOrganizations.length === 0 && !user?.organizationId) {
      // El equipo de ExperienceBT entra a un evento o a una compra sin nombrar cliente: el recurso dice de quién es.
      // Solo fija la organización por omisión de un operador que ya puede ver todas; nunca amplía a nadie más.
      return from(this.organizationOfResource(request)).pipe(
        mergeMap((organizationId) =>
          this.tenantContext.run(
            { organizationId: organizationId ?? undefined, userId: user?.sub, privileged },
            () => next.handle(),
          ),
        ),
      );
    }
    const base = { organizationId: user?.organizationId, userId: user?.sub, privileged };
    if (user?.eventScoped && !privileged) {
      // Cuenta limitada a ciertos eventos: la lista viaja en el contexto para que cada servicio filtre.
      return from(
        this.prisma.eventAssignment.findMany({ where: { userId: user.sub }, select: { eventId: true } }),
      ).pipe(
        mergeMap((rows) =>
          this.tenantContext.run({ ...base, eventIds: rows.map((r) => r.eventId) }, () => next.handle()),
        ),
      );
    }
    return this.tenantContext.run(base, () => next.handle());
  }

  private async organizationOfResource(request: TenantRequest): Promise<string | null> {
    const pick = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : null);
    const eventId = pick(request.params?.eventId) ?? pick(request.query?.eventId);
    if (eventId) {
      const event = await this.prisma.event.findUnique({ where: { id: eventId }, select: { organizationId: true } });
      return event?.organizationId ?? null;
    }
    const orderId = pick(request.params?.orderId) ?? (/\/orders\/[^/]+$/.test(request.path ?? '') ? pick(request.params?.id) : null);
    if (orderId) {
      const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { organizationId: true } });
      return order?.organizationId ?? null;
    }
    return null;
  }

  private requestedOrganizations(request: TenantRequest): string[] {
    const candidates = [
      request.params?.organizationId,
      request.params?.orgId,
      request.query?.organizationId,
      request.query?.orgId,
      request.body?.organizationId,
      request.body?.orgId,
    ];
    return candidates.filter((value): value is string => typeof value === 'string' && value !== '');
  }
}
