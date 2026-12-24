import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './auth.types';
import { ORGANIZATION_WIDE_KEY, type OrganizationWideMode } from './organization-wide.decorator';
import { resolveRequestEventId } from './request-event-id';

/**
 * Hace cumplir el alcance por evento en la API, no solo en la interfaz.
 *
 * Un usuario con `eventScoped = true` solo puede tocar los eventos que tenga en
 * `EventAssignment`. Esconder el evento en la app no basta: quien conozca un
 * id podria pedirlo directo. Este guard mira el `eventId` de la ruta, la query,
 * el header `x-event-id` o el cuerpo, y si el usuario esta limitado y no tiene
 * asignacion, responde 403 — no 404, para no convertir la respuesta en un
 * oraculo de que ids existen (misma politica que `TenantContextService`).
 *
 * Solo consulta la base de datos en el caso raro (usuario limitado); para todos
 * los demas no cuesta nada. Va DESPUES de `JwtAuthGuard`.
 *
 * `eventId` se resuelve en `resolveRequestEventId`: params → query → header
 * (`x-event-id`) → body.
 */
@Injectable()
export class EventScopeGuard implements CanActivate {
  constructor(
    private prisma: PrismaService,
    private reflector: Reflector = new Reflector(),
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      params?: Record<string, string>;
      query?: Record<string, unknown>;
      headers?: Record<string, unknown>;
      body?: Record<string, unknown>;
    }>();
    const user = request.user;
    if (!user || user.role === 'SUPER_ADMIN') return true;

    const eventId = resolveRequestEventId(request);
    if (user.eventScoped) this.assertNotOrganizationWide(context, eventId);
    if (!eventId) return true;

    // Evento de otro cliente: 403 aquí, para todas las rutas con sesión a la vez, en lugar de
    // depender de que cada servicio filtre por organización al cargar el evento.
    if (user.role !== 'CUSTOMER' && user.organizationId) {
      const event = await this.prisma.event.findUnique({
        where: { id: eventId },
        select: { organizationId: true },
      });
      if (event && event.organizationId !== user.organizationId) {
        throw new ForbiddenException('Sin acceso a este evento');
      }
    }

    if (!user.eventScoped) return true;

    const assigned = await this.prisma.eventAssignment.findUnique({
      where: { userId_eventId: { userId: user.sub, eventId } },
      select: { id: true },
    });
    if (!assigned) throw new ForbiddenException('Sin acceso a este evento');
    return true;
  }

  /** Los totales de todo el cliente incluyen eventos que esta persona no tiene asignados. */
  private assertNotOrganizationWide(context: ExecutionContext, eventId: string | null): void {
    const targets = [context.getHandler?.(), context.getClass?.()].filter((t) => typeof t === 'function');
    if (!targets.length) return;
    const mode = this.reflector.getAllAndOverride<OrganizationWideMode | undefined>(
      ORGANIZATION_WIDE_KEY,
      targets as Parameters<Reflector['getAllAndOverride']>[1],
    );
    if (mode === 'always' || (mode === 'unless-event' && !eventId)) {
      throw new ForbiddenException('Tu cuenta está limitada a ciertos eventos: abre uno de los tuyos.');
    }
  }
}
