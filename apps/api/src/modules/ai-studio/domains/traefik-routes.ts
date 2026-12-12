/**
 * Rutas dinámicas de Traefik por cliente (file provider). Cada cliente tiene un
 * archivo `ebt-tenant-<slug>.yml` en TRAEFIK_DYNAMIC_DIR; Traefik lo vigila y
 * pide el certificado (HTTP-01) sólo para los hosts escritos, que se escriben
 * hasta que su DNS ya resuelve al servidor: así no se queman intentos de ACME.
 *
 * Los servicios y middlewares viven en el proveedor docker (labels del
 * compose), por eso se referencian con `@docker`.
 */
export type TenantSurface = 'storefront' | 'boxoffice' | 'manager' | 'admin' | 'access';

/** Dominio propio del evento (venta de boletos) y su www. */
export type CustomSurface = 'custom' | 'custom-www';

/** Hosts del dominio propio: el dominio y su www, si no es el subdominio de siempre. */
export function customDomainHosts(
  customDomain: string | null | undefined,
  storefrontHost: string,
): Array<{ surface: CustomSurface; host: string }> {
  const d = customDomain?.trim().toLowerCase().replace(/\.$/, '');
  if (!d || d === storefrontHost.toLowerCase()) return [];
  const apex = d.startsWith('www.') ? d.slice(4) : d;
  return [
    { surface: 'custom', host: apex },
    { surface: 'custom-www', host: `www.${apex}` },
  ];
}

/** Todas las superficies que alguna vez se dieron de alta (para leer y limpiar estados viejos). */
export const KNOWN_SURFACES: TenantSurface[] = ['storefront', 'boxoffice', 'manager', 'admin', 'access'];
/**
 * Lo único que se crea por cliente: su tienda. La taquilla es una sola
 * (taquilla.experiencebt.com.mx, con todos los eventos) y el panel también
 * (admin.experiencebt.com.mx). Decisión de Adam, 12-12-2026.
 */
export const ALL_SURFACES: TenantSurface[] = ['storefront'];

export function tenantHosts(
  slug: string,
  root: string,
  surfaces: TenantSurface[] = ALL_SURFACES,
): Array<{ surface: TenantSurface; host: string }> {
  const map: Record<TenantSurface, string> = {
    storefront: `${slug}.${root}`,
    boxoffice: `taquilla.${slug}.${root}`,
    manager: `manager.${slug}.${root}`,
    admin: `admin.${slug}.${root}`,
    access: `acceso.${slug}.${root}`,
  };
  return surfaces.map((surface) => ({ surface, host: map[surface] }));
}

export type RouteServices = {
  web: string;
  api: string;
  manager: string;
  taquilla: string;
  certResolver: string;
  publicMiddleware: string;
  panelMiddleware: string;
};

export const DEFAULT_ROUTE_SERVICES: RouteServices = {
  web: process.env.TRAEFIK_SERVICE_WEB || 'ebt-web@docker',
  api: process.env.TRAEFIK_SERVICE_API || 'ebt-api@docker',
  manager: process.env.TRAEFIK_SERVICE_MANAGER || 'ebt-manager@docker',
  taquilla: process.env.TRAEFIK_SERVICE_TAQUILLA || 'ebt-taquilla@docker',
  certResolver: process.env.TRAEFIK_CERT_RESOLVER || 'letsencrypt',
  publicMiddleware: process.env.TRAEFIK_MIDDLEWARE_PUBLIC || 'ebt-sec-pub@docker',
  panelMiddleware: process.env.TRAEFIK_MIDDLEWARE_PANEL || 'ebt-sec@docker',
};

function safeName(s: string): string {
  return s.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
}

/**
 * YAML de Traefik para los hosts dados. `customDomain` (dominio propio del
 * cliente) se sirve como storefront.
 */
export function buildTenantRoutesYaml(
  slug: string,
  hosts: Array<{ surface: TenantSurface | CustomSurface; host: string }>,
  svc: RouteServices = DEFAULT_ROUTE_SERVICES,
): string {
  const lines: string[] = [
    `# Generado por ExperienceBT (dominios automáticos). No editar a mano: se reescribe.`,
    `# Cliente: ${slug}`,
    'http:',
    '  routers:',
  ];
  const router = (name: string, rule: string, service: string, middleware: string, priority?: number) => {
    lines.push(`    ${name}:`);
    lines.push(`      rule: "${rule}"`);
    lines.push('      entryPoints: [websecure]');
    lines.push(`      service: ${service}`);
    lines.push(`      middlewares: [${middleware}]`);
    if (priority) lines.push(`      priority: ${priority}`);
    lines.push('      tls:');
    lines.push(`        certResolver: ${svc.certResolver}`);
  };
  for (const { surface, host } of hosts) {
    if (!/^[a-z0-9.-]+$/i.test(host)) continue;
    const base = `ebt-t-${safeName(slug)}-${safeName(surface)}`;
    const hostRule = `Host(\`${host}\`)`;
    if (surface === 'storefront' || surface === 'custom' || surface === 'custom-www') {
      router(`${base}-api`, `${hostRule} && PathPrefix(\`/api\`)`, svc.api, svc.panelMiddleware, 100);
      router(base, hostRule, svc.web, svc.publicMiddleware);
    } else if (surface === 'boxoffice') {
      router(`${base}-api`, `${hostRule} && PathPrefix(\`/api\`)`, svc.api, svc.panelMiddleware, 100);
      router(base, hostRule, svc.taquilla, svc.panelMiddleware);
    } else {
      router(`${base}-api`, `${hostRule} && PathPrefix(\`/api\`)`, svc.api, svc.panelMiddleware, 100);
      router(base, hostRule, svc.manager, svc.panelMiddleware);
    }
  }
  if (lines.length === 4) lines.push('    {}');
  return `${lines.join('\n')}\n`;
}

export function routesFileName(slug: string): string {
  return `ebt-tenant-${safeName(slug)}.yml`;
}
