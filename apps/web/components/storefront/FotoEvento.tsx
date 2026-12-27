'use client';

import { foto as fuente } from '@/components/auto/photo';
import { useSiteBrand } from '@/components/SiteBrand';
import styles from './FotoEvento.module.scss';

/** Foto del evento sobre un mensaje corto. Sin foto del evento no deja hueco. */
export function FotoEvento() {
  const { foto } = useSiteBrand();
  if (!foto) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...fuente(foto)} className={styles.foto} sizes="(max-width: 640px) 100vw, 640px" alt="" width={1280} height={720} decoding="async" />
  );
}
