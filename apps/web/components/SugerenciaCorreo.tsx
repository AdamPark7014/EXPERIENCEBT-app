'use client';

import { sugerirCorreo } from '@/lib/correo';
import styles from './SugerenciaCorreo.module.scss';

/** «¿Es ana@gmail.com?» bajo el campo, con un toque para corregirlo. No estorba si el correo está bien. */
export function SugerenciaCorreo({ correo, onCorregir }: { correo: string; onCorregir: (correo: string) => void }) {
  const propuesta = sugerirCorreo(correo);
  return (
    <div aria-live="polite">
      {propuesta ? (
        <p className={styles.sugerencia}>
          <span>
            ¿Quisiste escribir <strong>{propuesta}</strong>?
          </span>
          <button type="button" onClick={() => onCorregir(propuesta)}>
            Corregir
          </button>
        </p>
      ) : null}
    </div>
  );
}
