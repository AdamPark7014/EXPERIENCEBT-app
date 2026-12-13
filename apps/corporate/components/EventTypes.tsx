import type { ReactNode } from 'react';
import styles from './EventTypes.module.css';

/**
 * Franja de tipos de evento con iconos de linea en cromo. Los trazos toman el
 * degradado #ebt-chrome-stroke definido una vez en el <svg> oculto de abajo.
 */
const p = {
  fill: 'none',
  stroke: 'url(#ebt-chrome-stroke)',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const TYPES: readonly { label: string; icon: ReactNode }[] = [
  {
    label: 'Conciertos',
    icon: (
      <g {...p}>
        <rect x="11" y="4" width="10" height="16" rx="5" />
        <path d="M11 10h10M11 14h10" />
        <path d="M7.5 17a8.5 8.5 0 0 0 17 0" />
        <path d="M16 25.5V29M11.5 29h9" />
      </g>
    ),
  },
  {
    label: 'Ferias',
    icon: (
      <g {...p}>
        <circle cx="16" cy="13" r="9" />
        <circle cx="16" cy="13" r="1.6" />
        <path d="M16 4v18M7 13h18M9.6 6.6l12.8 12.8M22.4 6.6 9.6 19.4" />
        <path d="M11 29l5-8 5 8M8.5 29h15" />
      </g>
    ),
  },
  {
    label: 'Palenques',
    icon: (
      <g {...p}>
        <ellipse cx="16" cy="22" rx="12" ry="5" />
        <ellipse cx="16" cy="22" rx="6.5" ry="2.4" />
        <path d="M4 22v-3.5M28 22v-3.5M10 17.8v-2.6M22 17.8v-2.6" />
        <path d="M16 4v5M10 6l2.4 4M22 6l-2.4 4" />
      </g>
    ),
  },
  {
    label: 'Teatro',
    icon: (
      <g {...p}>
        <path d="M4 6h12v7a6 6 0 0 1-12 0z" />
        <path d="M7 10.5h2M11 10.5h2M7.5 15a3 3 0 0 0 5 0" />
        <path d="M16 12h12v7a6 6 0 0 1-12 0" />
        <path d="M19 16.5h2M23 16.5h2M19.5 22a3 3 0 0 1 5 0" />
      </g>
    ),
  },
  {
    label: 'Deportes',
    icon: (
      <g {...p}>
        <circle cx="16" cy="16" r="11" />
        <path d="M16 10.5l4.4 3.2-1.7 5.2h-5.4l-1.7-5.2z" />
        <path d="M16 10.5V5.2M20.4 13.7l5-1.6M18.7 18.9l3.1 4.2M13.3 18.9l-3.1 4.2M11.6 13.7l-5-1.6" />
      </g>
    ),
  },
  {
    label: 'Festivales',
    icon: (
      <g {...p}>
        <path d="M4.5 27 16 9l11.5 18" />
        <path d="M12.5 27 16 19.5l3.5 7.5" />
        <path d="M16 9V3.5l5.5 2-5.5 2" />
        <path d="M2.5 27h27" />
      </g>
    ),
  },
  {
    label: 'Congresos',
    icon: (
      <g {...p}>
        <circle cx="16" cy="6.5" r="2.8" />
        <path d="M11 15a5 5 0 0 1 10 0" />
        <path d="M7 17h18M9.5 17l1.5 12h10l1.5-12" />
        <path d="M14 22h4" />
      </g>
    ),
  },
  {
    label: 'Experiencias',
    icon: (
      <g {...p}>
        <path d="M4 9h24v4.5a2.5 2.5 0 0 0 0 5V23H4v-4.5a2.5 2.5 0 0 0 0-5z" />
        <path d="M20.5 9v14" strokeDasharray="1.5 2" />
        <path d="M12 12.2l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z" />
      </g>
    ),
  },
];

export function EventTypes() {
  return (
    <section className={styles.strip} aria-labelledby="tipos-titulo">
      <svg width="0" height="0" className={styles.defs} aria-hidden focusable="false">
        <defs>
          <linearGradient id="ebt-chrome-stroke" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.35" stopColor="#c2c8d0" />
            <stop offset="0.55" stopColor="#f4f6f9" />
            <stop offset="0.8" stopColor="#9aa2ad" />
            <stop offset="1" stopColor="#e8ecf1" />
          </linearGradient>
        </defs>
      </svg>
      <h2 id="tipos-titulo" className={styles.srOnly}>
        Tipos de evento que operamos
      </h2>
      <ul className={styles.list} role="list">
        {TYPES.map((t) => (
          <li key={t.label} className={styles.item}>
            <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden focusable="false">
              {t.icon}
            </svg>
            <span className={styles.label}>{t.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
