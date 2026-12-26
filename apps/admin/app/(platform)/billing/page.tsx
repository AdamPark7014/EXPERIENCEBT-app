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
      <PageHeader bordered={false}
        title="Facturación"
        description="Lo que ExperienceBT cobra a cada organizador."
      />

      <div className={styles.layout}>
        <Section
          title="Planes y cargos"
          description="Los planes y cargos por cliente llegan aquí más adelante."
        >
          <EmptyState
            title="Próximamente"
            description="Mientras tanto, los datos fiscales y las facturas de cada organización están en su configuración."
            illustration="inbox"
            action={<Link href="/settings/organization">Abrir datos fiscales</Link>}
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
            <li>Pagos a promotores en Liquidaciones</li>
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
