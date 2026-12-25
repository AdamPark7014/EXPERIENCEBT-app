'use client';

import { readableOn } from '@/lib/brand-color';
import type { PlatformClientRow } from '@/lib/queries/platform-clients';
import { ClientMark } from './ClientMark';
import styles from './client.module.scss';

/** Foto de perfil del cliente: su logo, o sus iniciales sobre su color. */
export function ClientAvatar({ row, size = 56 }: { row: PlatformClientRow; size?: number }) {
  const theme = row.organization.tenantTheme;
  const bg = theme?.primaryColor ?? '#0b0c0f';
  return (
    <span
      className={styles.avatar}
      style={{ width: size, height: size, background: bg, color: readableOn(bg), fontSize: Math.max(12, size * 0.34) }}
      aria-hidden="true"
    >
      <ClientMark src={theme?.logoUrl || row.organization.logoUrl} name={row.organization.name} />
    </span>
  );
}
