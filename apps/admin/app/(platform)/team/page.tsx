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

      <div>
        {superAdmin ? (
          <AccountsPanel orgId={null} />
        ) : (
          <PlatformOpsDenied />
        )}

        <p className={styles.footNote}>
          Las cuentas de cada cliente se crean en su ficha, en <Link href="/clients">Clientes</Link>. Cada cambio queda
          en <Link href="/settings/audit">Auditoría</Link>.
        </p>
      </div>
    </div>
  );
}
