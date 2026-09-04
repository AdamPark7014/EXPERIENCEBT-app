'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@boletera/ui';
import { canOperateAccess } from '@/lib/access-roles';
import { useSession } from '@/lib/use-session';
import styles from './hub.module.scss';

/** Hub interno: escáner + bitácora. PROMOTER va a `/access/reports`. */
export default function AccessControlHubPage() {
  const { role, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!canOperateAccess(role)) {
      router.replace('/access/reports');
    }
  }, [role, router, status]);

  if (status === 'authenticated' && !canOperateAccess(role)) {
    return null;
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación · personal interno"
        title="Control de accesos"
        description="Escáner en puerta y reportes descargables de la bitácora TicketScan. No es el panel del organizador."
      />
      <ul className={styles.list}>
        <li>
          <Link href="/scanner" className={styles.card}>
            <strong>Escáner</strong>
            <span>Entrada / salida en vivo</span>
          </Link>
        </li>
        <li>
          <Link href="/access-control/reports" className={styles.card}>
            <strong>Reportes</strong>
            <span>CSV / XLSX de escaneos</span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
