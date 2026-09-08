import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './auth.types';

/**
 * Hace cumplir el alcance por evento en la API, no solo en la interfaz.
 *
 * Un usuario con `eventScoped = true` solo puede tocar los eventos que tenga en
 * `EventAssignment`. Esconder el evento en la app no basta: quien conozca un
 * id podria pedirlo directo. Este guard mira el `eventId` de la ruta, la query
 * o el cuerpo, y si el usuario esta limitado y no tiene asignacion, responde
 * 403 — no 404, para no convertir la respuesta en un oraculo de que ids existen
 * (misma politica que `TenantContextService`).
 *
 * Solo consulta la base de datos en el caso raro (usuario limitado); para todos
 * los demas no cuesta nada. Va DESPUES de `JwtAuthGuard`.
 */
@Injectable()
export class EventScopeGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      params?: Record<string, string>;
      query?: Record<string, unknown>;
      body?: Record<string, unknown>;
    }>();
    const user = request.user;
    if (!user || !user.eventScoped || user.role === 'SUPER_ADMIN') return true;

    const eventId = pickEventId(request.params) ?? pickEventId(request.query) ?? pickEventId(request.body);
    if (!eventId) return true;

    const assigned = await this.prisma.eventAssignment.findUnique({
      where: { userId_eventId: { userId: user.sub, eventId } },
      select: { id: true },
    });
    if (!assigned) throw new ForbiddenException('Sin acceso a este evento');
    return true;
  }
}

function pickEventId(source: Record<string, unknown> | undefined): string | null {
  if (!source) return null;
  for (const key of ['eventId', 'event_id']) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}
