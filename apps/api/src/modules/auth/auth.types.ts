import type { UserRole } from '@prisma/client';

export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  authSource?: 'bearer' | 'cookie';
  sid?: string;
  /**
   * Permisos efectivos en la organizacion (rol personalizado + politica del
   * usuario). Los calcula `JwtStrategy` con la fila fresca de la base de datos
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
  ipAddress?: string;
  userAgent?: string;
}
