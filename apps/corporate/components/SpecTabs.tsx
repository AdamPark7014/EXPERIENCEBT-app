'use client';

import { useState, type ReactNode } from 'react';
import styles from './SpecTabs.module.css';

export type SpecTab = {
  key: string;
  /** Nombre corto del botón: cabe en un cuarto de pantalla de celular. */
  short: string;
  icon: ReactNode;
  panel: ReactNode;
};

/**
 * Fichas de un servicio. En tableta y escritorio se ven las cuatro a la vez
 * (los envoltorios son `display: contents`, la rejilla es la del padre). En
 * celular cuatro listas seguidas por servicio eran nueve pantallas de texto:
 * ahí se muestra una ficha y cuatro botones para cambiarla.
 *
 * Sin JavaScript queda visible la primera ficha («Incluye»).
 */
export function SpecTabs({ label, tabs }: { label: string; tabs: readonly SpecTab[] }) {
  const [active, setActive] = useState(0);

  return (
    <>
      <div className={styles.tabs} role="group" aria-label={label}>
        {tabs.map((tab, index) => (
          <button
            key={tab.key}
            type="button"
            className={styles.tab}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
          >
            <span className={styles.tabIcon}>{tab.icon}</span>
            {tab.short}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.key}
          className={styles.panel}
          data-active={index === active ? 'true' : 'false'}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
