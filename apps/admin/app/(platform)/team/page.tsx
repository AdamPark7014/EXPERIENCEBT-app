'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import { AccountsPanel } from '@/components/platform/AccountsPanel';
import { useSession } from '@/lib/use-session';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

/**
 * Equipo interno de ExperienceBT (SUPER_ADMIN): quién administra la plataforma.
 * Las cuentas de cada cliente se crean en su ficha (Clientes → cliente → Equipo del cliente).
 */
export default function PlatformTeamPage() {
  const { allowed } = usePlatformOpsAccess();
  const { role } = useSession();
  if (!allowed) return <PlatformOpsDenied />;
  const superAdmin = (role ?? '').toUpperCase() === 'SUPER_ADMIN';

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Equipo"
        description="Las personas de ExperienceBT con acceso a todos los clientes y eventos."
      />

      <div className={styles.layout}>
        {superAdmin ? (
          <AccountsPanel orgId={null} />
        ) : (
          <PlatformOpsDenied />
        )}

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Relacionado</h2>
              <p>
                Las cuentas de cada cliente (administradores, operación, taquilla y acceso) se crean
                en su ficha. Los cambios quedan en Auditoría.
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/clients">Clientes</Link>
            <Link href="/settings/audit">Auditoría</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
