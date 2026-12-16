import type { IconName } from './icons';

/**
 * Colores de los íconos del panel (pedido de Adam, 12-12: íconos de color como
 * su panel de Arta). Cada uno lleva el ícono en blanco con contraste ≥ 3:1.
 * Nunca dorado: la marca ExperienceBT es negro y plata con color en los íconos.
 */
export const ICON_COLORS = {
  blue: '#2f6fed',
  violet: '#7c5cff',
  orange: '#ea580c',
  green: '#16a34a',
  red: '#e5484d',
  teal: '#0d9488',
  pink: '#db2777',
  sky: '#0284c7',
  slate: '#64748b',
} as const;

const C = ICON_COLORS;

const BY_ICON: Partial<Record<IconName, string>> = {
  home: C.blue,
  events: C.violet,
  calendar: C.red,
  series: C.violet,
  orders: C.orange,
  mapPin: C.teal,
  channels: C.sky,
  campaigns: C.pink,
  resale: C.orange,
  analytics: C.blue,
  reports: C.sky,
  egress: C.slate,
  payouts: C.green,
  fraud: C.red,
  scanner: C.teal,
  branding: C.pink,
  payments: C.green,
  platform: C.blue,
  waitlist: C.orange,
  partners: C.violet,
  billing: C.green,
  season: C.violet,
  team: C.sky,
  audit: C.slate,
  user: C.sky,
  building: C.pink,
  external: C.teal,
  check: C.green,
  chat: C.violet,
};

export function iconColor(name: IconName): string {
  return BY_ICON[name] ?? C.slate;
}
