import type { CSSProperties } from 'react';
import { iconoSvg, type PapelesDeColor, type RecetaLogo } from '@boletera/shared';
import { FONT_PAIR_VARS } from '@/lib/auto-brand-css';
import styles from './Logotipo.module.scss';

/**
 * Logotipo del evento: símbolo sobre su color y el nombre en uno o dos renglones. Los trazos salen de la biblioteca de
 * `@boletera/shared` (nada de fuera), por eso se ponen directo.
 */
export function Logotipo({ receta, papeles, nombre, solo = false }: { receta: RecetaLogo; papeles: PapelesDeColor; nombre: string; solo?: boolean }) {
  const icono = <span className={styles.icono} data-solo={solo ? '' : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconoSvg(receta, papeles, 100, !solo) }} />;
  if (solo) return icono;
  const letra = `--font-${FONT_PAIR_VARS[receta.letra]}-heading`;
  return (
    <span className={styles.logotipo} role="img" aria-label={nombre}>
      {icono}
      <span className={styles.nombre} data-letra={receta.letra} style={{ fontFamily: `var(${letra})`, '--n': Math.max(...receta.lineas.map((l) => l.length)) } as CSSProperties} aria-hidden="true">
        {receta.lineas.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
    </span>
  );
}
