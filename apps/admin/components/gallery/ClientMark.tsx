'use client';

import { useArtInfo } from '@/lib/art-analysis';
import { initialsOf } from '@/lib/brand-color';
import styles from './client.module.scss';

/**
 * Lo que va dentro del círculo de un cliente: su logotipo entero o sus iniciales. Un logotipo muy ancho no cabe en un
 * círculo sin cortarse (Adam, 25-12-2026), así que ahí van las iniciales, igual que en la cabecera de la barra.
 */
export function ClientMark({ src, name }: { src: string | null | undefined; name: string }) {
  const { info, failed } = useArtInfo(src);
  if (failed || (info && info.aspect > 1.45)) return <>{initialsOf(name)}</>;
  if (!info || !src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={40} height={40} className={styles.mark} data-transparent={info.transparent || undefined} />
  );
}
