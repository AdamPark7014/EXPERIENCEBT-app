import type { CSSProperties } from 'react';
import type { IconName } from './icons';

/**
 * Íconos 3D de los módulos (los mismos de las apps, la taquilla y la tienda). Se hacen con
 * `.ai/maquetas/fuente/iconos.py`. Los que solo son un gesto (cerrar, menú, flechas) siguen siendo de línea.
 */
const MODULO: Partial<Record<IconName, string>> = {
  home: 'inicio',
  events: 'eventos',
  calendar: 'calendario',
  series: 'calendario',
  orders: 'ventas',
  mapPin: 'llegar',
  channels: 'taquilla',
  campaigns: 'enviar',
  resale: 'compartir',
  analytics: 'reportes',
  reports: 'recibo',
  payouts: 'pago',
  fraud: 'escudo',
  scanner: 'accesos',
  branding: 'arte',
  payments: 'cortes',
  platform: 'ajustes',
  waitlist: 'reloj',
  partners: 'clientes',
  billing: 'recibo',
  season: 'estrella',
  team: 'equipo',
  audit: 'escudo',
  search: 'buscar',
  bell: 'avisos',
  help: 'preguntas',
  user: 'cuenta',
  building: 'clientes',
  external: 'pagina',
  chat: 'chat',
};

export function tiene3D(name: IconName): boolean {
  return name in MODULO;
}

export function Icono3D({ name, size = 28, style }: { name: IconName; size?: number; style?: CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivo local de 6 KB, sin optimizador
    <img
      src={`/iconos/${MODULO[name] ?? 'info'}-claro.webp`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ display: 'block', flex: 'none', width: size, height: size, ...style }}
    />
  );
}
