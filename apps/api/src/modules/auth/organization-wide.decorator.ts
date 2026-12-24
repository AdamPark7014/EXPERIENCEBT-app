import { SetMetadata } from '@nestjs/common';

export const ORGANIZATION_WIDE_KEY = 'organizationWide';

/**
 * Datos de toda la organización (ventas, clientes, liquidaciones). Quien está limitado a ciertos eventos
 * (`eventScoped`) no los ve:
 *  - `always`: la ruta no sabe filtrar por evento, así que nunca.
 *  - `unless-event`: se permite si la petición nombra un evento suyo (`EventScopeGuard` ya comprobó que lo es).
 */
export type OrganizationWideMode = 'always' | 'unless-event' | 'never';

export const OrganizationWide = (mode: OrganizationWideMode = 'always') => SetMetadata(ORGANIZATION_WIDE_KEY, mode);
