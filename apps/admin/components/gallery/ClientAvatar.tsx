'use client';

import { initialsOf, readableOn } from '@/lib/brand-color';
import type { PlatformClientRow } from '@/lib/queries/platform-clients';
import styles from './client.module.scss';

/** Foto de perfil del cliente: su logo, o sus iniciales sobre su color. */
export function ClientAvatar({ row, size = 56 }: { row: PlatformClientRow; size?: number }) {
  const theme = row.organization.tenantTheme;
  const logo = theme?.logoUrl || row.organization.logoUrl;
  const bg = theme?.primaryColor ?? '#0b0c0f';
  return (
    <span className={styles.avatar} style={{ width: size, height: size, background: bg }} aria-hidden="true">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" width={40} height={40} />
      ) : (
        <span style={{ color: readableOn(bg), fontSize: size * 0.34 }}>{initialsOf(row.organization.name)}</span>
      )}
    </span>
  );
}

