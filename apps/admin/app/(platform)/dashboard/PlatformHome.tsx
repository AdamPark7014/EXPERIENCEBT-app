'use client';

import Link from 'next/link';
import { Button, PageHeader, Section } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { usePlatformClients } from '@/lib/queries/platform-clients';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

const SHORTCUTS = [
  { href: '/clients', label: 'Clientes', hint: 'Alta Organization + TenantTheme' },
  { href: '/tenants', label: 'Tenants', hint: 'Subdomains / slugs' },
  { href: '/themes', label: 'Temas', hint: 'Colores y logos' },
  { href: '/domains', label: 'Dominios', hint: 'Tres hosts por evento' },
  { href: '/billing', label: 'Facturación', hint: 'Stub SaaS' },
  { href: '/team', label: 'Equipo', hint: 'Ops plataforma' },
  { href: '/audit', label: 'Auditoría', hint: 'Bitácora (org sesión)' },
] as const;

export function PlatformHome() {
  const { allowed } = usePlatformOpsAccess();
  const clientsQuery = usePlatformClients(allowed);
  const rows = clientsQuery.data ?? [];
  const withCustomDomain = rows.filter(
    (row) => row.organization.tenantTheme?.customDomain,
  ).length;
  const verified = rows.filter((row) => row.organization.verified).length;

  if (!allowed) return <PlatformOpsDenied />;

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="ExperienceBT · Plataforma"
        title="Operaciones"
        description="Todos los clientes. Chrome corporativo negro/blanco/plata. No es manager.{evento}."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void clientsQuery.refetch()}
          >
            Actualizar
          </Button>
        }
      />

      {clientsQuery.isPending && rows.length === 0 ? (
        <QueryLoading label="Cargando clientes…" />
      ) : clientsQuery.error ? (
        <QueryError
          error={clientsQuery.error}
          onRetry={() => void clientsQuery.refetch()}
        />
      ) : (
        <div className={styles.statGrid}>
          <div className={styles.stat}>
            <strong>{rows.length}</strong>
            <span>Clientes con tema</span>
          </div>
          <div className={styles.stat}>
            <strong>{verified}</strong>
            <span>Verificados</span>
          </div>
          <div className={styles.stat}>
            <strong>{withCustomDomain}</strong>
            <span>Con customDomain</span>
          </div>
          <div className={styles.stat}>
            <strong>{rows.length * 3}</strong>
            <span>Hosts de evento</span>
          </div>
        </div>
      )}

      <div className={styles.layout}>
        <Section
          title="Subdivisiones"
          description="IA de plataforma. Live donde hay API; stubs honestos donde falta."
        >
          <ul className={styles.hintList}>
            {SHORTCUTS.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
                {' — '}
                {item.hint}
              </li>
            ))}
          </ul>
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Cutover</h2>
              <p>
                Preview: admin-preview (compose). DNS de admin./apex/demo/panel
                no se toca desde este código.
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/clients">Crear cliente</Link>
            <Link href="/domains">Mapa de hosts</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
