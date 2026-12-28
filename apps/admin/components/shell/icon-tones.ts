import type { IconName } from './icons';

/**
 * Colores de los íconos del panel (pedido de Adam, 12-12: íconos de color como
 * su panel de Arta). Cada uno lleva el ícono en blanco con contraste ≥ 3:1.
 * Nunca dorado: la marca ExperienceBT es negro y plata con color en los íconos.
 */
export const ICON_COLORS = {
  blue: '#1f5eff',
  violet: '#7048e8',
  orange: '#c2620a',
  green: '#11845b',
  red: '#e5484d',
  teal: '#0c8599',
  pink: '#d6336c',
  sky: '#1971c2',
  slate: '#64748b',
} as const;

const C = ICON_COLORS;

const BY_ICON: Partial<Record<IconName, string>> = {
  home: C.blue,
  events: C.pink,
  calendar: C.red,
  series: C.violet,
  orders: C.green,
  mapPin: C.teal,
  channels: C.sky,
  campaigns: C.pink,
  resale: C.orange,
  analytics: C.blue,
  reports: C.sky,
  egress: C.slate,
  payouts: C.orange,
  fraud: C.red,
  scanner: C.teal,
  branding: C.pink,
  payments: C.slate,
  platform: C.blue,
  waitlist: C.orange,
  partners: C.violet,
  billing: C.green,
  season: C.violet,
  team: C.sky,
  audit: C.slate,
  user: C.sky,
  building: C.violet,
  external: C.teal,
  check: C.green,
  chat: C.violet,
  grid: C.slate,
  door: C.orange,
  layers: C.green,
  bank: C.violet,
  card: C.green,
  monitor: C.sky,
};

export function iconColor(name: IconName): string {
  return BY_ICON[name] ?? C.slate;
}
