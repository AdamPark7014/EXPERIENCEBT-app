'use client';

import { useEffect, useState } from 'react';
import { applyTheme, readThemeChoice, saveThemeChoice, type ThemeChoice } from '@/lib/theme';
import styles from './ThemeSwitch.module.scss';

const OPTIONS: { id: ThemeChoice; label: string }[] = [
  { id: 'dark', label: 'Oscuro' },
  { id: 'light', label: 'Claro' },
  { id: 'system', label: 'Automático' },
];

/** Claro, oscuro o el del equipo. Cambia al instante y se recuerda en esta terminal. */
export function ThemeSwitch() {
  const [choice, setChoice] = useState<ThemeChoice>('dark');

  useEffect(() => {
    setChoice(readThemeChoice());
  }, []);

  // En «Automático» sigue al equipo si cambia de claro a oscuro con la taquilla abierta.
  useEffect(() => {
    if (choice !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const sync = () => applyTheme('system');
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [choice]);

  return (
    <div className={styles.switch} role="radiogroup" aria-label="Tema de la taquilla">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={choice === o.id}
          className={styles.option}
          onClick={() => {
            setChoice(o.id);
            saveThemeChoice(o.id);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
