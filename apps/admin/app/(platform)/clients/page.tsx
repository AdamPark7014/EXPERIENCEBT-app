'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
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
import { useSession } from '@/lib/use-session';
import styles from './clients.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

function formatWhen(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PlatformClientsPage() {
  const router = useRouter();
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');

  const clientsQuery = usePlatformClients(allowed);
  const rows = clientsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<PlatformClientRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Cliente',
        width: 220,
        sortValue: (row) => row.organization.name,
        render: (row) => (
          <div className={styles.orgMeta}>
            <strong>{row.organization.name}</strong>
            <span>
              {row.organization.tenantTheme?.wordmark ?? row.organization.email}
            </span>
          </div>
        ),
      },
      {
        key: 'slug',
        header: 'Slug',
        width: 120,
        sortValue: (row) => row.organization.slug,
        render: (row) => (
          <Badge tone="neutral" variant="soft" size="sm">
            {row.organization.tenantTheme?.subdomain ?? row.organization.slug}
          </Badge>
        ),
      },
      {
        key: 'hosts',
        header: 'Hosts',
        width: 280,
        resizable: false,
        render: (row) => (
          <div className={styles.hostsCell}>
            <span className={styles.hostLine} title={row.hosts.storefront}>
              {row.hosts.storefront}
            </span>
            <span className={styles.hostLine} title={row.hosts.boxoffice}>
              {row.hosts.boxoffice}
            </span>
            <span className={styles.hostLine} title={row.hosts.manager}>
              {row.hosts.manager}
            </span>
          </div>
        ),
      },
      {
        key: 'brand',
        header: 'Marca',
        width: 100,
        resizable: false,
        render: (row) => {
          const accent =
            row.organization.tenantTheme?.accentColor ??
            row.organization.tenantTheme?.primaryColor ??
            '#0a0a0a';
          return (
            <span
              className={styles.swatch}
              style={{ background: accent }}
              title={accent}
            />
          );
        },
      },
      {
        key: 'country',
        header: 'País',
        width: 72,
        sortValue: (row) => row.organization.country,
        render: (row) => row.organization.country,
      },
      {
        key: 'createdAt',
        header: 'Alta',
        width: 110,
        sortValue: (row) => new Date(row.organization.createdAt).getTime(),
        render: (row) => (
          <span className={styles.muted}>{formatWhen(row.organization.createdAt)}</span>
        ),
      },
    ],
    [],
  );

  if (!allowed) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="Solo operadores de plataforma"
          description="ADMIN o SUPER_ADMIN con permiso tenant:manage pueden gestionar clientes."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Plataforma"
        title="Clientes"
        description="Organizaciones PROMOTER con TenantTheme y tres hostnames (storefront, taquilla, manager)."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void clientsQuery.refetch()}
            >
              Actualizar
            </Button>
            <Button type="button" size="sm" onClick={() => router.push('/clients/nuevo')}>
              Nuevo cliente
            </Button>
          </>
        }
      />

      <Section
        title="Clientes con tema"
        description="Alta ultra-personalizada: org + marca + invite stub + shell de temporada. DNS/Traefik salen como checklist (Adam)."
      >
        {clientsQuery.isPending && rows.length === 0 ? (
          <QueryLoading label="Cargando clientes…" />
        ) : clientsQuery.error ? (
          <QueryError
            error={clientsQuery.error}
            onRetry={() => void clientsQuery.refetch()}
          />
        ) : (
          <DataTable
            label="Clientes de plataforma"
            columns={columns}
            data={rows}
            rowKey={(row) => row.organization.id}
            loading={clientsQuery.isPending}
            maxHeight={560}
            empty={
              <EmptyState
                title="Sin clientes"
                description="Usa Nuevo cliente para crear Organization + TenantTheme + kit de ops."
                illustration="inbox"
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => router.push('/clients/nuevo')}
                  >
                    Abrir wizard
                  </Button>
                }
              />
            }
          />
        )}
      </Section>
    </div>
  );
}
