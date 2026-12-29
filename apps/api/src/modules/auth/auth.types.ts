import type { UserRole } from '@prisma/client';

export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  authSource?: 'bearer' | 'cookie';
  sid?: string;
  /**
   * Permisos efectivos (org, o org+evento si la peticion trae eventId).
   * Los calcula `JwtStrategy` con la fila fresca de la base de datos
   * en cada peticion, asi que un cambio de permisos surte efecto en la
   * siguiente llamada, sin esperar a que caduque el token.
   *
   * Opcional para no romper a quien construya este objeto a mano en pruebas:
   * sin el campo, `RolesGuard` vuelve al mapa estatico del enum.
   */
  permissions?: string[];
  /** Solo alcanza los eventos asignados. `EventScopeGuard` lo hace cumplir. */
  eventScoped?: boolean;
}

export interface AuthRequest {
  headers: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string>;
  user?: AuthenticatedUser;
  ip?: string;
  socket: { remoteAddress?: string };
}

export interface SessionContext {
  /** Entra desde una app, no desde un navegador. */
  native?: boolean;
  ipAddress?: string;
  userAgent?: string;
}
