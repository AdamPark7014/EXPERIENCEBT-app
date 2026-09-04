'use client';

<<<<<<< HEAD
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS } from '@/components/shell/nav-config';

const GROUP = NAV_GROUPS.find((g) => g.id === 'team')!;

export default function TeamHubPage() {
  return <SubdivisionHub group={GROUP} />;
=======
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
        eyebrow="Plataforma"
        title="Equipo"
        description="Operadores ExperienceBT (TI). Distinto del personal del organizador en manager."
      />

      <div className={styles.layout}>
        <Section
          title="Operadores de plataforma"
          description="No hay API dedicada de team platform todavía. El roster de evento vive en /staff."
        >
          <EmptyState
            title="Sin roster de plataforma"
            description="Alta de SUPER_ADMIN / ADMIN se hace por seed o SQL ops. Este panel no inventa invites ni tokens."
            illustration="inbox"
          />
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Relacionado</h2>
              <p>
                Personal de taquilla/escáner del cliente activo: panel Personal.
                Bitácora de acciones: Auditoría (hoy scoped a la org de sesión).
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/staff">Personal (org)</Link>
            <Link href="/audit">Auditoría</Link>
          </div>
        </aside>
      </div>
    </div>
  );
>>>>>>> cursor/platform-admin-panels
}
