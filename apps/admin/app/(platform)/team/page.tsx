'use client';

import Link from 'next/link';
import { EmptyState, PageHeader, Section } from '@boletera/ui';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

/**
 * Platform ops team — not the event staff roster (/staff).
 */
export default function PlatformTeamPage() {
  const { allowed } = usePlatformOpsAccess();
  if (!allowed) return <PlatformOpsDenied />;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Equipo"
        description="Las personas de ExperienceBT con acceso a todos los eventos."
      />

      <div className={styles.layout}>
        <Section
          title="Equipo ExperienceBT"
        >
          <EmptyState
            title="Todavía no se administra desde aquí"
            description="Para dar acceso a alguien del equipo, pídeselo a soporte técnico."
            illustration="inbox"
          />
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Relacionado</h2>
              <p>
                El personal de taquilla y escáner de cada cliente está en Personal.
                Los cambios hechos en el panel quedan en Auditoría.
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/staff">Personal</Link>
            <Link href="/audit">Auditoría</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
