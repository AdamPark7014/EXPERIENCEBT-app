'use client';

/**
 * Shared gate for platform-only subdivisions.
 * Requires ADMIN/SUPER_ADMIN + tenant:manage (same as /clients).
 */

import { EmptyState } from '@boletera/ui';
import { useSession } from '@/lib/use-session';
import styles from '../_styles/ops.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

export function usePlatformOpsAccess(): {
  allowed: boolean;
  role: string | null | undefined;
} {
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');
  return { allowed, role };
}

export function PlatformOpsDenied() {
  return (
    <div className={styles.page}>
      <EmptyState
        title="Solo operadores de plataforma"
        description="Esta sección es solo para el equipo de ExperienceBT. Si la necesitas, pide acceso a tu administrador."
        illustration="error"
      />
    </div>
  );
}
