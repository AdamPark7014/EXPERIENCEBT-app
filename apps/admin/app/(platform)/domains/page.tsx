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

type DomainRow = {
  id: string;
  orgName: string;
  slug: string;
  customDomain: string | null;
  storefront: string;
  boxoffice: string;
  manager: string;
};

export default function DomainsPage() {
  const { allowed } = usePlatformOpsAccess();
  const clientsQuery = usePlatformClients(allowed);
  const rows = useMemo<DomainRow[]>(() => {
    return (clientsQuery.data ?? []).map((row: PlatformClientRow) => ({
      id: row.organization.id,
      orgName: row.organization.name,
      slug: row.organization.tenantTheme?.subdomain ?? row.organization.slug,
      customDomain: row.organization.tenantTheme?.customDomain ?? null,
      storefront: row.hosts.storefront,
      boxoffice: row.hosts.boxoffice,
      manager: row.hosts.manager,
    }));
  }, [clientsQuery.data]);

  const columns = useMemo<DataTableColumn<DomainRow>[]>(
    () => [
      {
        key: 'org',
        header: 'Cliente',
        width: 180,
        sortValue: (row) => row.orgName,
        render: (row) => (
          <div className={styles.orgMeta}>
            <strong>{row.orgName}</strong>
            <span>{row.slug}</span>
          </div>
        ),
      },
      {
        key: 'hosts',
        header: 'Hosts de evento',
        width: 300,
        render: (row) => (
          <div className={styles.hostsCell}>
            <span className={styles.hostLine} title={row.storefront}>
              {row.storefront}
            </span>
            <span className={styles.hostLine} title={row.boxoffice}>
              {row.boxoffice}
            </span>
            <span className={styles.hostLine} title={row.manager}>
              {row.manager}
            </span>
          </div>
        ),
      },
      {
        key: 'custom',
        header: 'customDomain',
        width: 180,
        sortValue: (row) => row.customDomain ?? '',
        render: (row) =>
          row.customDomain ? (
            <Badge tone="neutral" variant="soft" size="sm">
              {row.customDomain}
            </Badge>
          ) : (
            <span className={styles.muted}>—</span>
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
        title="Dominios"
        description="Tres hosts por cliente (storefront / taquilla / manager). DNS A y Traefik los pone ops — este panel no cutover."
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
          title="Mapa de hosts"
          description="Calculado con eventHostnames(slug, root). Apex/admin/demo/panel no se listan aquí."
        >
          {clientsQuery.isPending && rows.length === 0 ? (
            <QueryLoading label="Cargando dominios…" />
          ) : clientsQuery.error ? (
            <QueryError
              error={clientsQuery.error}
              onRetry={() => void clientsQuery.refetch()}
            />
          ) : (
            <DataTable
              label="Dominios de clientes"
              columns={columns}
              data={rows}
              rowKey={(row) => row.id}
              loading={clientsQuery.isPending}
              maxHeight={520}
              empty={
                <EmptyState
                  title="Sin hosts"
                  description="Sin clientes con TenantTheme no hay hosts de evento que mostrar."
                  illustration="inbox"
                />
              }
            />
          )}
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Cutover</h2>
              <p>
                `admin.`, apex, `demo.` y `panel.` siguen en DigitalOcean hasta
                que Adam pida fase 9. Preview: `admin-preview.` (compose profile).
              </p>
            </div>
          </div>
          <ul className={styles.hintList}>
            <li>No genera labels Traefik desde la UI.</li>
            <li>No inventa registros DNS.</li>
            <li>Alta de cliente → ops apunta A → Hetzner.</li>
          </ul>
          <div className={styles.linkRow}>
            <Link href="/clients">Clientes</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
