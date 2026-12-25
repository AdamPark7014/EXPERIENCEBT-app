/**
 * Dirección de la tienda de UN cliente (su dominio propio o su subdominio), para las ligas que van por correo.
 * `WEB_URL` es una sola tienda: usarla para todos mandaba a los compradores de un cliente a la página de otro.
 */
export type StoreTheme = { subdomain?: string | null; customDomain?: string | null } | null | undefined;

export function storeUrl(theme: StoreTheme): string {
  const root = process.env.EVENT_ROOT_DOMAIN?.trim();
  let base = process.env.WEB_URL || 'http://localhost:3000';
  if (theme?.customDomain) base = `https://${theme.customDomain}`;
  else if (theme?.subdomain && root) base = `https://${theme.subdomain}.${root}`;
  return base.replace(/\/$/, '');
}
