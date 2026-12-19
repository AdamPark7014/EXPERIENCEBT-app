import type { EventModeSectionId } from './event-mode-nav';

/**
 * ES + EN search terms for EVENT MODE Cmd-K entries.
 * Labels stay Spanish; keywords catch the EN path segments and synonyms.
 */
export const EVENT_MODULE_KEYWORDS: Record<
  EventModeSectionId,
  readonly string[]
> = {
  overview: [
    'overview',
    'resumen',
    'inicio',
    'home',
    'dashboard',
    'estado',
    'inventario',
  ],
  sales: [
    'sales',
    'ventas',
    'venta',
    'órdenes',
    'ordenes',
    'orders',
    'order',
    'compras',
    'boletos',
    'pedidos',
  ],
  'box-office': [
    'box-office',
    'box office',
    'taquillas',
    'taquilla',
    'pos',
    'punto de venta',
    'caja',
  ],
  access: [
    'access',
    'accesos',
    'acceso',
    'escáner',
    'escaner',
    'scanner',
    'puerta',
    'aforo',
    'check-in',
    'checkin',
    'qr',
    'entradas',
  ],
  channels: [
    'channels',
    'canales',
    'canal',
    'web',
    'asignaciones',
    'distribución',
    'distribucion',
  ],
  users: [
    'users',
    'usuarios',
    'usuario',
    'equipo',
    'team',
    'staff',
    'roles',
    'permisos',
  ],
  analytics: [
    'analytics',
    'analítica',
    'analitica',
    'métricas',
    'metricas',
    'reportes',
    'ritmo',
    'stats',
    'kpi',
  ],
  'public-page': [
    'public-page',
    'public page',
    'página pública',
    'pagina publica',
    'landing',
    'storefront',
    'public',
    'web pública',
    'web publica',
  ],
  settings: [
    'settings',
    'configuración',
    'configuracion',
    'config',
    'precios',
    'inventario',
    'publicar',
    'pricing',
  ],
};

/** Cmd-K / breadcrumb Spanish labels (nav may still say Overview). */
export const EVENT_MODULE_CMD_LABELS: Record<EventModeSectionId, string> = {
  overview: 'Resumen',
  sales: 'Ventas',
  'box-office': 'Taquillas',
  access: 'Accesos',
  channels: 'Canales',
  users: 'Usuarios',
  analytics: 'Analítica',
  'public-page': 'Página de venta',
  settings: 'Configuración',
};
