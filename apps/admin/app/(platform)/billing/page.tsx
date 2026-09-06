'use client';

import Link from 'next/link';
import { EmptyState, PageHeader, Section } from '@boletera/ui';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

/**
 * SaaS / platform billing — coming soon.
 * Per-org CFDI APIs exist under /billing/:orgId — not a platform catalog yet.
 */
export default function PlatformBillingPage() {
  const { allowed } = usePlatformOpsAccess();
  if (!allowed) return <PlatformOpsDenied />;

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Plataforma"
        title="Facturación"
        description="Planes, cargos a organizadores y liquidación de plataforma ExperienceBT."
      />

      <div className={styles.layout}>
        <Section
          title="Catálogo de plataforma"
          description="Planes SaaS e invoices de plataforma en preparación."
        >
          <EmptyState
            title="Próximamente"
            description="La facturación SaaS de plataforma aún no está disponible. Mientras tanto, el perfil fiscal y CFDI por organización siguen en Ajustes."
            illustration="inbox"
          />
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Disponible hoy</h2>
              <p>Perfil fiscal y CFDI por organización activa.</p>
            </div>
          </div>
          <ul className={styles.hintList}>
            <li>Perfil fiscal (RFC) por organización</li>
            <li>Emisión / consulta de CFDI</li>
            <li>Liquidaciones de promoter en Liquidaciones</li>
          </ul>
          <div className={styles.linkRow}>
            <Link href="/payouts">Liquidaciones</Link>
            <Link href="/settings/organization">Organización activa</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
