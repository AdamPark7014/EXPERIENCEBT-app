'use client';

import Link from 'next/link';
import { Button, PageHeader, Section } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { ShellIcon, type IconName } from '@/components/shell/icons';
import { usePlatformClients } from '@/lib/queries/platform-clients';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

const SHORTCUTS: readonly {
  href: string;
  label: string;
  hint: string;
  icon: IconName;
}[] = [
  {
    href: '/clients',
    label: 'Clientes',
    hint: 'Alta Organization + TenantTheme',
    icon: 'building',
  },
  {
    href: '/tenants',
    label: 'Tenants',
    hint: 'Subdomains / slugs',
    icon: 'platform',
  },
  {
    href: '/themes',
    label: 'Temas',
    hint: 'Colores y logos',
    icon: 'branding',
  },
  {
    href: '/domains',
    label: 'Dominios',
    hint: 'Tres hosts por evento',
    icon: 'external',
  },
  {
    href: '/billing',
    label: 'Facturación',
    hint: 'Stub SaaS',
    icon: 'billing',
  },
  {
    href: '/team',
    label: 'Equipo',
    hint: 'Ops plataforma',
    icon: 'team',
  },
  {
    href: '/audit',
    label: 'Auditoría',
    hint: 'Bitácora (org sesión)',
    icon: 'audit',
  },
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
        eyebrow="EXPERIENCEBT · Plataforma"
        title="Operaciones"
        description="Chrome corporativo negro/blanco/plata. Subdivisiones de aprovisionamiento — no es manager.{evento}."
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

      <Section
        title="Subdivisiones"
        description="Hubs de plataforma. Live donde hay API; stubs honestos donde falta."
      >
        <ul className={styles.hubGrid} aria-label="Subdivisiones de plataforma">
          {SHORTCUTS.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={styles.hubCard}>
                <span className={styles.hubIcon} aria-hidden="true">
                  <ShellIcon name={item.icon} size={20} />
                </span>
                <span className={styles.hubBody}>
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </span>
                <span className={styles.hubChevron} aria-hidden="true">
                  <ShellIcon name="chevronRight" size={16} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <aside className={styles.card}>
        <div className={styles.cardHead}>
          <div>
            <h2>Cutover</h2>
            <p>
              Preview: admin-preview (compose). DNS de admin./apex/demo/panel no
              se toca desde este código.
            </p>
          </div>
        </div>
        <div className={styles.linkRow}>
          <Link href="/clients">Crear cliente</Link>
          <Link href="/domains">Mapa de hosts</Link>
        </div>
      </aside>
    </div>
  );
}
