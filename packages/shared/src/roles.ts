/**
 * Tipos de cuenta de ExperienceBT: un solo lugar para su nombre y para saber quién es del equipo.
 *
 * `ADMIN` es de UN cliente (la API lo limita a su organización); solo `SUPER_ADMIN` opera la plataforma.
 */

const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'Comprador',
  ARTIST: 'Artista',
  SCANNER: 'Acceso',
  TAQUILLA: 'Taquilla',
  VENUE_MANAGER: 'Encargado del recinto',
  PROMOTER: 'Organizador',
  ADMIN: 'Administrador del cliente',
  SUPER_ADMIN: 'Administración de ExperienceBT',
};

function clave(role: string | null | undefined): string {
  return (role ?? '').trim().toUpperCase();
}

/** Equipo de ExperienceBT: ve todos los clientes. */
export function isPlatformRole(role: string | null | undefined): boolean {
  return clave(role) === 'SUPER_ADMIN';
}

/** Nombre del tipo de cuenta para mostrar; nunca el código interno. */
export function accountRoleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[clave(role)] ?? 'Cuenta';
}
