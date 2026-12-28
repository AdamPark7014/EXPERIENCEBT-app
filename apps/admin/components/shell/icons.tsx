'use client';

import { useId } from 'react';
import type { SVGProps } from 'react';
import { LogoMark as BrandMark } from '@/components/brand/EbtLogo';

export type IconName =
  | 'home'
  | 'events'
  | 'calendar'
  | 'series'
  | 'orders'
  | 'mapPin'
  | 'channels'
  | 'campaigns'
  | 'resale'
  | 'analytics'
  | 'reports'
  | 'egress'
  | 'payouts'
  | 'fraud'
  | 'scanner'
  | 'branding'
  | 'payments'
  | 'platform'
  | 'waitlist'
  | 'partners'
  | 'billing'
  | 'season'
  | 'team'
  | 'audit'
  | 'search'
  | 'bell'
  | 'help'
  | 'menu'
  | 'close'
  | 'logout'
  | 'chevronDown'
  | 'chevronRight'
  | 'star'
  | 'starFilled'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'panelLeft'
  | 'panelLeftClose'
  | 'user'
  | 'building'
  | 'keyboard'
  | 'lock'
  | 'external'
  | 'upload'
  | 'check'
  | 'dot'
  | 'chat'
  | 'grid'
  | 'door'
  | 'layers'
  | 'bank'
  | 'card';

type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
};

const PATHS: Record<IconName, string> = {
  upload: 'M12 16V4M7 9l5-5 5 5M4 15v5h16v-5',
  home: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  events: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14.5 7v2M14.5 11v2M14.5 15v2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  series: 'M4 5h12M4 12h16M4 19h9M18 8v8',
  orders: 'M6 3.5h12v17l-3-1.7-3 1.7-3-1.7-3 1.7zM9.5 8.5h5M9.5 12.5h5',
  mapPin:
    'M12 21s-7-7-7-12a7 7 0 0 1 14 0c0 5-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  channels: 'M4 9.5 5.5 4.5h13L20 9.5M4 9.5a2.66 2.66 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.66 2.66 0 0 0 5.33 0M5.5 12.5v7h13v-7M10 19.5v-4h4v4',
  campaigns: 'M3 11l18-7-7 18-2-7-9-4z',
  resale:
    'M7 7h13l-1.5 9H7zM7 7 6 4H3M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  analytics: 'M3 21V3M3 21h18M7 17v-5M11 17v-9M15 17v-3M19 17v-7',
  reports: 'M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9.5 16.5v-3M12.5 16.5v-5M15.5 16.5v-2',
  egress: 'M4 12h10M14 12l-3-3M14 12l-3 3M18 5v14',
  payouts: 'M4 7.5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7.5a2 2 0 0 1 2-2h11v2M16 13.5h.01',
  fraud: 'M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7l8-4zM9 12l2 2 4-4',
  scanner:
    'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M3 12h18',
  branding:
    'M12 3a9 9 0 1 0 9 9c0-1-3 0-5-2s-1-5-2-6-1-1-2-1zM7 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM16 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM16 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM10 17a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  payments: 'M4 6h6M14 6h6M4 12h2M10 12h10M4 18h8M16 18h4M12 4v4M8 10v4M14 16v4',
  platform: 'M4 6h16v12H4zM8 10h8M8 14h5M12 2v4M12 18v4',
  waitlist: 'M4 6h16v12H4zM8 10h8M8 14h5M12 2v4',
  partners: 'M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7l8-4zM9 12h6M12 9v6',
  billing:
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15h6M9 11h6',
  season: 'M4 4h16v4H4zM4 10h10v10H4zM16 10h4v10h-4z',
  team: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  audit:
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  chat: 'M5 5h14v10H9l-4 4z',
  bell: 'M6 8a6 6 0 1 1 12 0v5l2 3H4l2-3V8zM10 19a2 2 0 1 0 4 0',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-1 .4-1 1.2-1 1.7M12 17h.01',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  chevronDown: 'M6 9l6 6 6-6',
  chevronRight: 'M9 6l6 6-6 6',
  star: 'M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.9 7.2 18l.9-5.4L4.2 8.7l5.4-.8z',
  starFilled:
    'M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.9 7.2 18l.9-5.4L4.2 8.7l5.4-.8z',
  sun: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z',
  monitor: 'M3 5h18v12H3zM8 21h8M12 17v4',
  panelLeft: 'M4 4h16v16H4zM10 4v16',
  panelLeftClose: 'M4 4h16v16H4zM14 4v16M8 9l-2 3 2 3',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  building: 'M4 21h16M6 21V5h8v16M14 9h4v12M9 9h2M9 13h2M9 17h2',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M7 15h10',
  external: 'M14 4h6v6M10 14 20 4M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  check: 'M5 12l5 5L20 7',
  dot: 'M12 12h.01',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  door: 'M3 20.5h18M6 20.5V4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16M14 12.5h.01',
  layers: 'M12 3.5l8.5 4.7-8.5 4.7-8.5-4.7zM3.5 12.4l8.5 4.7 8.5-4.7M3.5 16.3 12 21l8.5-4.7',
  bank: 'M4 9.5 12 4l8 5.5zM6.5 9.5v7M10.2 9.5v7M13.8 9.5v7M17.5 9.5v7M4 20h16M5 16.5h14',
  card: 'M3 6.5h18v11H3zM3 10.5h18M7 14.5h3',
};

export function ShellIcon({ name, size = 18, ...rest }: IconProps) {
  const filled = name === 'starFilled';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path
        d={PATHS[name]}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Marca en el shell. Platform = EBT; terror = geométrica B/N; pumpkin = calabaza. */
/** Logo de ExperienceBT en la barra lateral: el boleto cromado (el mismo del login y el corporativo). */
export function LogoMark({ size = 28 }: { size?: number }) {
  const id = useId();
  return <EbtMark gid={`ebt-mark-${id.replace(/[^a-zA-Z0-9]/g, '')}`} size={size} />;
}

function EbtMark({ gid, size }: { gid: string; size: number }) {
  return (
    <span
      style={{ display: 'inline-flex', width: size, height: size, padding: size * 0.1, borderRadius: size * 0.27, background: '#0c0d10' }}
      aria-hidden="true"
    >
      <BrandMark gid={gid} />
    </span>
  );
}
