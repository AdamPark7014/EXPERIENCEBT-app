import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);



/**
 * El promotor solo consulta su evento (Adam, 13-12-2026: «debe de solamente ver… nosotros se lo creamos»).
 * Toda ruta que cambia algo le está cerrada salvo las que llevan esta marca: cálculos y
 * reportes que se piden por POST pero no modifican nada.
 */
export const PROMOTER_READ_ONLY_EXEMPT_KEY = 'promoterReadOnlyExempt';
export const PromoterMayPost = () => SetMetadata(PROMOTER_READ_ONLY_EXEMPT_KEY, true);
