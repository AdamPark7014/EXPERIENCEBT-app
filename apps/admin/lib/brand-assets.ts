import { parseExperienceHost, isPlatformAdminSurface } from '@boletera/shared';

/**
 * Qué identidad visual corresponde a cada Host.
 *
 * Esta imagen sirve cuatro dominios de **dos marcas distintas**:
 * `admin.experiencebt.com.mx` es ExperienceBT (la boletera) y
 * `manager./admin./acceso.terror.` son Casa del Terror (el evento). Con iconos
 * estáticos en `public/` las cuatro compartían archivo, y durante meses las
 * cuatro sirvieron la calabaza naranja de Pumpkin — una marca de un producto
 * que ya no existe.
 *
 * Por eso los iconos y el manifiesto se resuelven en route handlers que leen el
 * Host, y no como archivos fijos.
 */
export type BrandAssets = {
  /** Prefijo de los archivos en `public/brand/`. */
  key: 'ebt' | 'terror';
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
};

const EBT: BrandAssets = {
  key: 'ebt',
  name: 'ExperienceBT · Plataforma',
  shortName: 'ExperienceBT',
  description: 'Panel de plataforma: clientes, eventos y accesos de ExperienceBT',
  themeColor: '#0a0a0c',
};

const TERROR: BrandAssets = {
  key: 'terror',
  name: 'Casa del Terror · Panel',
  shortName: 'Terror',
  description: 'Panel y escáner de acceso de Casa del Terror',
  themeColor: '#0a0a0c',
};

/** Marca por slug de evento. Al dar de alta un cliente nuevo se añade aquí. */
// Casa del Terror / Pumpkin fueron pruebas (Adam, 12-12): ya no se sirven. Los eventos reales
// toman su marca del tema en la base (login y panel), no de esta tabla.
const POR_TENANT: Record<string, BrandAssets> = {};
void TERROR;

export function brandAssetsForHost(host: string | null | undefined): BrandAssets {
  if (!host) return EBT;
  const parsed = parseExperienceHost(host);
  if (isPlatformAdminSurface(parsed.surface)) return EBT;
  const porTenant = parsed.tenantSlug ? POR_TENANT[parsed.tenantSlug] : undefined;
  // Un tenant sin marca propia cae en ExperienceBT, no en la del evento
  // anterior: es preferible ver la marca de la casa que la de un cliente ajeno.
  return porTenant ?? EBT;
}
