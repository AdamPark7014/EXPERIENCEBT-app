export type BreadcrumbCrumb = {
  label: string;
  href?: string;
};

/** Human labels for known path segments. Technical IDs are never shown. */
const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Inicio',
  events: 'Eventos',
  new: 'Nuevo',
  series: 'Series',
  calendar: 'Calendario',
  orders: 'Ventas',
  inventory: 'Inventario',
  reservations: 'Reservaciones',
  maps: 'Creador de mapas',
  channels: 'Canales',
  campaigns: 'Campañas',
  pricing: 'Precios',
  crm: 'CRM',
  memberships: 'Membresías',
  sponsorships: 'Patrocinios',
  resale: 'Reventa',
  analytics: 'Analítica',
  ai: 'IA',
  reports: 'Reportes',
  modulos: 'Módulos',
  egress: 'Salida del público',
  payouts: 'Liquidaciones',
  fraud: 'Antifraude',
  scanner: 'Escáner',
  mobile: 'Móvil / PDA',
  access: 'Puerta en vivo',
  'access-control': 'Control de accesos',
  'access-zones': 'Zonas',
  zones: 'Zonas',
  validaciones: 'Validaciones',
  validations: 'Validaciones',
  dispositivos: 'Dispositivos',
  devices: 'Dispositivos',
  traffic: 'Entradas y salidas',
  staff: 'Personal',
  settings: 'Configuración',
  branding: 'Marca',
  payments: 'Cobros',
  organization: 'Organización',
  team: 'Equipo',
  clients: 'Clientes',
  accounting: 'Contabilidad',
  recintos: 'Recintos',
  domains: 'Dominios',
  tenants: 'Subdominios',
  themes: 'Marcas',
  platform: 'Capacidades',
  waitlist: 'Lista de espera',
  partners: 'Aliados',
  billing: 'Facturación',
  cfdi: 'CFDI',
  season: 'Abonos',
  automations: 'Automatizaciones',
  integrations: 'Integraciones',
  'api-management': 'Gestión de API',
  audit: 'Auditoría',
  venues: 'Recintos',
  '3d': 'Estudio 3D',
  map: 'Vista planta',
  // EVENT MODE segments (EN canon + ES aliases while Agent 4 migrates)
  sales: 'Ventas',
  // Solo queda en /clients/:id/ventas; dentro de un evento manda EVENT_MODULE_LABELS.
  ventas: 'Abonos y reportes',
  'box-office': 'Taquillas',
  taquillas: 'Taquillas',
  accesos: 'Accesos',
  users: 'Usuarios',
  usuarios: 'Usuarios',
  'public-page': 'Página de venta',
  'pagina-publica': 'Página de venta',
  configuracion: 'Configuración',
  hub: 'Fechas y precios',
  overview: 'Resumen',
  nuevo: 'Nuevo',
};

/** Module labels under `/events/:eventId/…` (overrides flat GLOBAL labels). */
const EVENT_MODULE_LABELS: Record<string, string> = {
  conversation: 'Mensajes',
  team: 'Equipo',
  sales: 'Ventas',
  ventas: 'Ventas',
  'box-office': 'Taquillas',
  taquillas: 'Taquillas',
  access: 'Accesos',
  accesos: 'Accesos',
  channels: 'Canales',
  users: 'Usuarios',
  usuarios: 'Usuarios',
  analytics: 'Analítica',
  'public-page': 'Página de venta',
  'pagina-publica': 'Página de venta',
  settings: 'Configuración',
  configuracion: 'Configuración',
  hub: 'Fechas y precios',
  overview: 'Resumen',
};

const PARENT_DETAIL_LABEL: Record<string, string> = {
  events: 'Evento',
  clients: 'Cliente',
  orders: 'Compra',
  venues: 'Recinto',
  recintos: 'Recinto',
  campaigns: 'Detalle de campaña',
  partners: 'Aliado',
};

function isTechnicalId(segment: string): boolean {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) {
    return true;
  }
  if (/^c[a-z0-9]{20,}$/i.test(segment)) return true;
  if (/^[0-9]{6,}$/.test(segment)) return true;
  if (segment.length >= 20 && /^[a-z0-9_-]+$/i.test(segment) && !SEGMENT_LABELS[segment]) {
    return true;
  }
  return false;
}

export type VenueNameLookup = ReadonlyMap<string, string>;
export type EventNameLookup = ReadonlyMap<string, string>;

/**
 * Builds readable breadcrumbs from the current pathname.
 * Skips raw identifiers; resolves venue/event names when available.
 * EVENT MODE: Experience / Eventos / {title} / {módulo}
 */
const WHOLE_PATH_LABELS: Record<string, string> = {
  '/access/reports': 'Aforo',
};

export function buildBreadcrumbs(
  pathname: string,
  venueNames?: VenueNameLookup,
  eventNames?: EventNameLookup,
): BreadcrumbCrumb[] {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return [{ label: 'Inicio', href: '/dashboard' }];
  }
  // Rutas que el menú nombra distinto a sus segmentos: la miga dice lo mismo que el menú.
  const whole = WHOLE_PATH_LABELS[`/${segments.join('/')}`];
  if (whole) return [{ label: 'ExperienceBT', href: '/dashboard' }, { label: whole }];

  const crumbs: BreadcrumbCrumb[] = [{ label: 'ExperienceBT', href: '/dashboard' }];
  let acc = '';
  let underEventWorkspace = false;

  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i]!;
    acc += `/${segment}`;
    const isLast = i === segments.length - 1;
    const parent = i > 0 ? segments[i - 1]! : null;

    if (isTechnicalId(segment) || (parent && PARENT_DETAIL_LABEL[parent] && eventNames?.has(segment))) {
      let label = 'Detalle';
      if ((parent === 'venues' || parent === 'recintos') && venueNames?.has(segment)) {
        label = venueNames.get(segment)!;
      } else if (segments[0] === 'accounting') {
        // Contabilidad / {cliente} / {evento}.
        label = eventNames?.get(segment) ?? (i === 1 ? 'Cliente' : 'Evento');
      } else if ((parent === 'events' || parent === 'clients') && eventNames?.has(segment)) {
        // Mismo mapa para nombres de eventos y de clientes (ids distintos).
        label = eventNames.get(segment)!;
        if (parent === 'events') underEventWorkspace = true;
      } else if (parent && PARENT_DETAIL_LABEL[parent]) {
        label = PARENT_DETAIL_LABEL[parent]!;
        if (parent === 'events') underEventWorkspace = true;
      }
      crumbs.push({
        label,
        href: isLast ? undefined : acc,
      });
      continue;
    }

    const label =
      (underEventWorkspace ? EVENT_MODULE_LABELS[segment] : undefined) ??
      SEGMENT_LABELS[segment] ??
      segment
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');

    crumbs.push({
      label,
      href: isLast ? undefined : acc,
    });
  }

  return crumbs;
}
