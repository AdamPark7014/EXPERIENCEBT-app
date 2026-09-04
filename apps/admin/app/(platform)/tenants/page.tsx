'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Section,
  type DataTableColumn,
} from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import {
  usePlatformClients,
  type PlatformClientRow,
} from '@/lib/queries/platform-clients';
import {
  PlatformOpsDenied,
  usePlatformOpsAccess,
} from '../_lib/platform-ops-gate';
import styles from '../_styles/ops.module.scss';

export default function TenantsPage() {
  const { allowed } = usePlatformOpsAccess();
  const clientsQuery = usePlatformClients(allowed);
  const rows = clientsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<PlatformClientRow>[]>(
    () => [
      {
        key: 'tenant',
        header: 'Tenant',
        width: 160,
        sortValue: (row) =>
          row.organization.tenantTheme?.subdomain ?? row.organization.slug,
        render: (row) => (
          <Badge tone="neutral" variant="soft" size="sm">
            {row.organization.tenantTheme?.subdomain ?? row.organization.slug}
          </Badge>
        ),
      },
      {
        key: 'org',
        header: 'Organización',
        width: 220,
        sortValue: (row) => row.organization.name,
        render: (row) => (
          <div className={styles.orgMeta}>
            <strong>{row.organization.name}</strong>
            <span>{row.organization.type}</span>
          </div>
        ),
      },
      {
        key: 'verified',
        header: 'Estado',
        width: 110,
        sortValue: (row) => (row.organization.verified ? 1 : 0),
        render: (row) => (
          <Badge
            tone={row.organization.verified ? 'success' : 'warning'}
            variant="soft"
            size="sm"
          >
            {row.organization.verified ? 'Verificado' : 'Pendiente'}
          </Badge>
        ),
      },
      {
        key: 'theme',
        header: 'Tema',
        width: 120,
        render: (row) =>
          row.organization.tenantTheme ? (
            <span className={styles.muted}>Asignado</span>
          ) : (
            <span className={styles.muted}>Sin tema</span>
          ),
      },
    ],
    [],
  );

  if (!allowed) return <PlatformOpsDenied />;

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Plataforma"
        title="Tenants"
        description="Slug / subdomain por cliente. El tenant alimenta Host → storefront, taquilla y manager."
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

      <div className={styles.layout}>
        <Section
          title="Tenants con TenantTheme"
          description="Derivado de GET /admin/platform/clients. Alta nueva en Clientes."
        >
          {clientsQuery.isPending && rows.length === 0 ? (
            <QueryLoading label="Cargando tenants…" />
          ) : clientsQuery.error ? (
            <QueryError
              error={clientsQuery.error}
              onRetry={() => void clientsQuery.refetch()}
            />
          ) : (
            <DataTable
              label="Tenants"
              columns={columns}
              data={rows}
              rowKey={(row) => row.organization.id}
              loading={clientsQuery.isPending}
              maxHeight={520}
              empty={
                <EmptyState
                  title="Sin tenants"
                  description="Crea un cliente en /clients para generar Organization + TenantTheme."
                  illustration="inbox"
                />
              }
            />
          )}
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Notas ops</h2>
              <p>
                No hay endpoint aparte de tenants: el listado reutiliza platform
                clients. DNS y Traefik siguen fuera de este panel.
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/clients">Ir a Clientes</Link>
            <Link href="/domains">Ver dominios</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
