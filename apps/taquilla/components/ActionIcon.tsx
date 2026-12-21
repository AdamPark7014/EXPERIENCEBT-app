import styles from './ActionIcon.module.scss';

/** Ícono 3D de cada módulo, el mismo en el inicio y en el menú del celular (`public/iconos`). */
const ICONS = {
  inicio: 'inicio',
  venta: 'comprar',
  buscar: 'buscar',
  entrega: 'entrega',
  cortesia: 'regalo',
  reimprimir: 'imprimir',
  corte: 'cortes',
  ajustes: 'ajustes',
} as const;

export type Modulo = keyof typeof ICONS;

export function ActionIcon({ mod, bar = false }: { mod: Modulo; bar?: boolean }) {
  return (
    <span className={bar ? styles.bar : styles.icon} data-action-icon={bar ? undefined : ''} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- archivo local de 6 KB, sin optimizador */}
      <img src={`/iconos/${ICONS[mod]}-claro.webp`} alt="" draggable={false} />
    </span>
  );
}
