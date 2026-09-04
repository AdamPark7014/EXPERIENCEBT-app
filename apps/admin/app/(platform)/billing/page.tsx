'use client';

import Link from 'next/link';
import { EmptyState, PageHeader, Section } from '@boletera/ui';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

/**
 * SaaS / platform billing stub.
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
        description="Planes SaaS, cargos a organizers y liquidación ExperienceBT. API de catálogo aún no existe."
      />

      <div className={styles.layout}>
        <Section
          title="Estado"
          description="Stub honesto: sin planes, sin invoices de plataforma, sin inventar MP credentials."
        >
          <EmptyState
            title="Facturación de plataforma pendiente"
            description="Hoy solo hay perfil fiscal / CFDI por organización (endpoint /billing/:orgId). El cobro SaaS a clientes ExperienceBT no está modelado."
            illustration="inbox"
          />
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Qué sí existe</h2>
              <p>Fiscal por org (RFC, CFDI) cuando hay organizationId de sesión.</p>
            </div>
          </div>
          <ul className={styles.hintList}>
            <li>GET/POST /billing/:orgId/fiscal-profile</li>
            <li>GET /billing/:orgId/cfdi · stamp</li>
            <li>Liquidaciones de promoter → /payouts (otro panel)</li>
          </ul>
          <div className={styles.linkRow}>
            <Link href="/payouts">Liquidaciones</Link>
            <Link href="/settings/organization">Org activa</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
