import styles from './ActionIcon.module.scss';

/** Ícono de cada acceso del inicio, con el mismo color de módulo que el menú del celular (MobileNav). */
const ICONS = {
  venta: 'M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM10 7v12',
  buscar: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5.2 12.2L21 21',
  entrega: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21v-1a6 6 0 0 1 6-6h2M14.5 18.5l2 2 4-4.5',
  cortesia: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 7 4.5 7 3 9 2.5 10.5 4 11.5 5 12 7 12 7zm0 0c3 0 5-1 5-2.5C17 3 15 2.5 13.5 4 12.5 5 12 7 12 7z',
  reimprimir: 'M7 9V3h10v6M7 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z',
  corte: 'M4 6h16v12H4zM4 10h16M8 14h3',
  ajustes:
    'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3m0 14v3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M2 12h3m14 0h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
} as const;

export function ActionIcon({ mod }: { mod: keyof typeof ICONS }) {
  return (
    <span className={styles.icon} data-mod={mod} data-action-icon="" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d={ICONS[mod]} />
      </svg>
    </span>
  );
}
