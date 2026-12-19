import type { Request } from 'express';
import type { AuthenticatedUser } from './auth.types';
import { resolveEffectivePermissions } from './effective-permissions';
import { resolveRequestEventId } from './request-event-id';

/** Lo mínimo de Prisma que hace falta: así las pruebas pasan un doble sencillo. */
export interface AuthUserStore {
  user: {
    findUnique(args: {
      where: { id: string };
      select: Record<string, unknown>;
    }): Promise<unknown>;
  };
  session: {
    findUnique(args: {
      where: { id: string };
      select: Record<string, unknown>;
    }): Promise<unknown>;
  };
  eventAssignment: {
    findUnique(args: {
      where: { userId_eventId: { userId: string; eventId: string } };
      select: Record<string, unknown>;
    }): Promise<unknown>;
  };
}

type UserRow = {
  id: string;
  email: string;
  role: AuthenticatedUser['role'];
  organizationId: string | null;
  active: boolean;
  eventScoped: boolean;
  accessPolicy: { grants: string[]; revokes: string[] } | null;
  accessRole: { permissions: string[] } | null;
};

/**
 * Usuario de la petición a partir de un token ya verificado: SIEMPRE con la
 * fila fresca de la base (rol, organización, activo) y con la sesión viva.
 * Un token de alguien dado de baja, que cerró sesión o al que le cambiaron el
 * rol deja de valer en la siguiente petición, no cuando caduca.
 * Devuelve `null` si el token ya no representa a nadie.
 */
export async function loadAuthenticatedUser(
  store: AuthUserStore,
  request: Request,
  payload: { sub?: unknown; sid?: unknown },
): Promise<AuthenticatedUser | null> {
  if (typeof payload?.sub !== 'string' || !payload.sub) return null;
  const user = (await store.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      role: true,
      organizationId: true,
      active: true,
      eventScoped: true,
      // Van en la misma consulta: cero viajes extra para los permisos efectivos.
      accessPolicy: { select: { grants: true, revokes: true } },
      accessRole: { select: { permissions: true } },
    },
  })) as UserRow | null;
  if (!user?.active) return null;

  const sid = typeof payload.sid === 'string' && payload.sid ? payload.sid : undefined;
  if (sid) {
    const session = (await store.session.findUnique({
      where: { id: sid },
      select: { userId: true, expiresAt: true },
    })) as { userId: string; expiresAt: Date } | null;
    if (!session || session.userId !== user.id || session.expiresAt <= new Date()) {
      return null;
    }
  }

  // Misma resolución que EventScopeGuard: params → query → body.
  const eventId = resolveRequestEventId(request);
  let eventPolicy: { grants: string[]; revokes: string[] } | null = null;
  if (eventId) {
    eventPolicy = (await store.eventAssignment.findUnique({
      where: { userId_eventId: { userId: user.id, eventId } },
      select: { grants: true, revokes: true },
    })) as { grants: string[]; revokes: string[] } | null;
  }

  return {
    sub: user.id,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId ?? undefined,
    sid,
    authSource: request.authSource,
    permissions: resolveEffectivePermissions(
      user.role,
      user.accessPolicy,
      user.accessRole,
      eventId,
      eventPolicy,
    ),
    eventScoped: user.eventScoped,
  };
}
