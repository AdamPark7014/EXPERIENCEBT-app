import { accountRoleLabel } from '@boletera/shared';
import type { BadgeTone } from '@boletera/ui';

/** Roles invitables vía `POST /organization/:id/team`. */
export const TEAM_ROLE_VALUES = [
  'ADMIN',
  'PROMOTER',
  'VENUE_MANAGER',
  'TAQUILLA',
  'SCANNER',
] as const;

export type TeamRole = (typeof TEAM_ROLE_VALUES)[number];

export type RoleOption = {
  value: TeamRole;
  label: string;
  tone: BadgeTone;
  permissions: readonly string[];
};

export const TEAM_ROLES: readonly RoleOption[] = [
  {
    value: 'ADMIN',
    label: accountRoleLabel('ADMIN'),
    tone: 'accent',
    permissions: ['Eventos', 'Inventario', 'Equipo', 'Facturación', 'Auditoría'],
  },
  {
    value: 'PROMOTER',
    label: accountRoleLabel('PROMOTER'),
    tone: 'info',
    permissions: ['Ver eventos', 'Ver órdenes', 'Ver pagos', 'Reportes'],
  },
  {
    value: 'VENUE_MANAGER',
    label: accountRoleLabel('VENUE_MANAGER'),
    tone: 'success',
    permissions: ['Recinto', 'Mapas', 'Aforo', 'Accesos'],
  },
  {
    value: 'TAQUILLA',
    label: accountRoleLabel('TAQUILLA'),
    tone: 'warning',
    permissions: ['Vender', 'Órdenes', 'Accesos'],
  },
  {
    value: 'SCANNER',
    label: accountRoleLabel('SCANNER'),
    tone: 'neutral',
    permissions: ['Escanear boletos'],
  },
];

const ROLE_BY_VALUE = new Map<string, RoleOption>(
  TEAM_ROLES.map((role) => [role.value, role]),
);

export function isTeamRole(value: string): value is TeamRole {
  return ROLE_BY_VALUE.has(value);
}

export function roleLabel(role: string): string {
  return accountRoleLabel(role);
}

export function roleTone(role: string): BadgeTone {
  return ROLE_BY_VALUE.get(role)?.tone ?? 'neutral';
}

export function rolePermissions(role: string): readonly string[] {
  return ROLE_BY_VALUE.get(role)?.permissions ?? [];
}
