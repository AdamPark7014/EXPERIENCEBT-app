'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import styles from './hub.module.scss';

/** Lightweight hub so breadcrumbs / Control de accesos resolve. */
export default function AccessControlHubPage() {
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación"
        title="Control de accesos"
        description="Escáner en puerta y reportes descargables de la bitácora TicketScan."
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
