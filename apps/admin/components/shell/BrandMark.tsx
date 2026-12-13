'use client';

import { initialsOf } from '@/lib/brand-color';
import { useArtInfo } from '@/lib/art-analysis';
import styles from '@/app/(platform)/shell.module.scss';

/**
 * Sello del cliente en la cabecera de la barra (13-12-2026). Un logo cuadrado va entero sobre placa blanca;
 * uno muy ancho (como 1200×318) se vería diminuto en 32 px, así que se usa el monograma con el color del cliente.
 * Lo decide el análisis del arte al cargar: no hay nada que configurar por cliente.
 */
export function BrandMark({ src, name }: { src: string; name: string }) {
  const { info, failed } = useArtInfo(src);
  if (failed || (info && info.aspect > 1.45)) {
    return (
      <span className={styles.brandMonogram} aria-hidden="true">
        {initialsOf(name)}
      </span>
    );
  }
  return (
    <span className={styles.brandPlate}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className={styles.eventLogo} />
    </span>
  );
}
