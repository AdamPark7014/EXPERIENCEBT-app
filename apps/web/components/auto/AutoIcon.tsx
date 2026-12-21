import type { AutoIcon as AutoIconName } from '@boletera/shared';

/**
 * Íconos de línea (24×24, trazo 1.8) que la ficha puede pedir. `Record` con
 * todas las llaves: si la lista de `AUTO_ICONS` crece, el compilador exige el
 * dibujo aquí.
 */
const PATHS: Record<AutoIconName, string> = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z M19 11a7 7 0 0 1-14 0 M12 18v3',
  music: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  ticket: 'M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z M14 6v12',
  seat: 'M6 4h12v8H6Z M4 12h16v4H4Z M6 16v4 M18 16v4',
  qr: 'M4 4h6v6H4Z M14 4h6v6h-6Z M4 14h6v6H4Z M14 14h2v2h-2Z M18 18h2v2h-2Z M14 18h2 M18 14h2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2',
  calendar: 'M4 6h16v14H4Z M4 10h16 M8 3v4 M16 3v4',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  bus: 'M5 4h14v12H5Z M5 11h14 M7 16v3 M17 16v3 M8 13.5h.01 M16 13.5h.01',
  car: 'M5 16h14v-4l-2-5H7l-2 5Z M3 12h18 M7 16v2 M17 16v2 M7.5 13.5h.01 M16.5 13.5h.01',
  parking: 'M5 3h14v18H5Z M10 17V7h3a3 3 0 0 1 0 6h-3',
  shield: 'M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6Z M9 12l2 2 4-4',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z',
  food: 'M7 3v8 M5 3v5a2 2 0 0 0 4 0V3 M7 11v10 M15 3c-1.7 0-3 2.2-3 5s1.3 4 3 4v9 M15 12c1.7 0 3-1.2 3-4s-1.3-5-3-5',
  drink: 'M6 3h12l-1.5 7a4.5 4.5 0 0 1-9 0Z M12 14.5V21 M8 21h8',
  family: 'M7 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M17 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M4 21v-7l1-4h4l1 4v7 M14 21v-6l1-5h4l1 5v6 M12 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  kids: 'M12 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M7 11l5-2 5 2 M12 9v6 M9 21l3-6 3 6',
  ferris: 'M12 12m-7 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M12 5v14 M5 12h14 M7 7l10 10 M17 7 7 17 M8 21l4-9 4 9',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .5 2 1.5 3 2.5 3 0-3-1-5 0-8Z',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4Z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  gift: 'M4 10h16v11H4Z M3 7h18v3H3Z M12 7v14 M12 7c-2-4-6-4-6-1.5S12 7 12 7Z M12 7c2-4 6-4 6-1.5S12 7 12 7Z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0Z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9Z',
  mask: 'M4 6c3 1 13 1 16 0v5c0 5-3.6 9-8 9s-8-4-8-9Z M8.5 11h2 M13.5 11h2 M9.5 15c1.5 1 3.5 1 5 0',
  accessible: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M12 8v6h5l2 5 M8 10a6 6 0 1 0 8.5 7.5',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v6 M12 7.5h.01',
  pet: 'M5 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M19 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M9 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M15 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M12 12c-3 0-6 4-6 6.5S8 21 12 19c4 2 6 .5 6-.5S15 12 12 12Z',
  leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-14 15 M5 19 14 10',
  store: 'M4 9l1.5-5h13L20 9 M4 9h16v2a3 3 0 0 1-5.3 2A3 3 0 0 1 12 14a3 3 0 0 1-2.7-1A3 3 0 0 1 4 11Z M5 13v8h14v-8 M10 21v-5h4v5',
};

export function AutoIcon({ name }: { name: AutoIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name] ?? PATHS.star} />
    </svg>
  );
}

/** Archivo del ícono 3D de cada nombre (`public/iconos`); si `AUTO_ICONS` crece, el compilador lo pide aquí. */
const MODULO: Record<AutoIconName, string> = {
  mic: 'eventos',
  music: 'musica',
  ticket: 'comprar',
  seat: 'asiento',
  qr: 'boletos',
  clock: 'reloj',
  calendar: 'calendario',
  pin: 'llegar',
  bus: 'camion',
  car: 'carro',
  parking: 'estaciona',
  shield: 'escudo',
  star: 'estrella',
  food: 'comida',
  drink: 'bebida',
  family: 'equipo',
  kids: 'ninos',
  ferris: 'rueda',
  flame: 'fuego',
  camera: 'camara',
  gift: 'regalo',
  heart: 'corazon',
  sparkle: 'asistente',
  trophy: 'trofeo',
  mask: 'mascara',
  accessible: 'accesible',
  info: 'info',
  pet: 'mascota',
  leaf: 'hoja',
  store: 'taquilla',
};

/** Ícono 3D para tarjetas y datos; el de línea queda para botones. */
export function AutoIcon3D({ name }: { name: AutoIconName }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivo local de 6 KB, sin optimizador
    <img src={`/iconos/${MODULO[name] ?? 'estrella'}-claro.webp`} width={52} height={52} alt="" aria-hidden="true" loading="lazy" decoding="async" />
  );
}
