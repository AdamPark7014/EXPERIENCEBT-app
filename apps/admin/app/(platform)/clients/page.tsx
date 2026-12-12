'use client';

import { initialsOf, readableOn } from '@/lib/brand-color';

import Link from 'next/link';
import { useMemo } from 'react';
import { DataTable, EmptyState, PageHeader, Section, type DataTableColumn } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { usePlatformClients, type PlatformClientRow } from '@/lib/queries/platform-clients';
import { useSession } from '@/lib/use-session';
import styles from './clients.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);
const PANEL_HOST = 'admin.experiencebt.com.mx';

function formatWhen(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Dirección donde se venden los boletos: dominio propio si lo tiene, si no el subdominio. */
function saleHost(row: PlatformClientRow): string {
  return row.organization.tenantTheme?.customDomain || row.hosts.storefront;
}

/**
 * Clientes (12-12-2026): la lista de promotores con su marca y dónde venden.
 * El alta vive en «Nuevo evento» (/clients/nuevo); aquí ya no hay formulario.
 */
export default function PlatformClientsPage() {
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');
  const clientsQuery = usePlatformClients(allowed);
  const rows = clientsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<PlatformClientRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Cliente',
        width: 280,
        sortValue: (row) => row.organization.name,
        render: (row) => {
          const theme = row.organization.tenantTheme;
          return (
            <div className={styles.client}>
              <span
                className={styles.swatch}
                style={{ background: theme?.primaryColor ?? '#0b0c0f' }}
                aria-hidden="true"
              >
                {theme?.logoUrl ? (
                  <img src={theme.logoUrl} alt="" />
                ) : (
                  <span style={{ color: readableOn(theme?.primaryColor ?? '#0b0c0f') }}>
                    {initialsOf(row.organization.name)}
                  </span>
                )}
              </span>
              <span className={styles.clientText}>
                <strong>{row.organization.name}</strong>
                <span>{row.organization.email}</span>
              </span>
            </div>
          );
        },
      },
      {
        key: 'sale',
        header: 'Venta de boletos',
        width: 260,
        sortValue: (row) => saleHost(row),
        render: (row) => (
          <a className={styles.host} href={`https://${saleHost(row)}`} target="_blank" rel="noreferrer">
            {saleHost(row)}
          </a>
        ),
      },
      {
        key: 'panel',
        header: 'Entrada al panel',
        width: 220,
        render: () => <span className={styles.muted}>{PANEL_HOST}</span>,
      },
      {
        key: 'createdAt',
        header: 'Alta',
        width: 120,
        sortValue: (row) => new Date(row.organization.createdAt).getTime(),
        render: (row) => <span className={styles.muted}>{formatWhen(row.organization.createdAt)}</span>,
      },
    ],
    [],
  );

  if (!allowed) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Esta sección es para dar de alta y revisar clientes."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Clientes"
        description="Cada promotor con su marca y la dirección donde vende."
        actions={
          <Link href="/clients/nuevo" className={styles.primary}>
            Nuevo evento
          </Link>
        }
      />

      <Section
        title={`${rows.length} ${rows.length === 1 ? 'cliente' : 'clientes'}`}
        description="Todos entran al panel por la misma dirección y ven solo su evento."
      >
        {clientsQuery.isPending && rows.length === 0 ? (
          <QueryLoading label="Cargando clientes…" />
        ) : clientsQuery.error ? (
          <QueryError error={clientsQuery.error} onRetry={() => void clientsQuery.refetch()} />
        ) : (
          <DataTable
            label="Clientes"
            columns={columns}
            data={rows}
            rowKey={(row) => row.organization.id}
            loading={clientsQuery.isPending}
            maxHeight={560}
            rowHeight={60}
            empty={
              <EmptyState
                title="Aún no hay clientes"
                description="Da de alta el primero con su arte, su promotor y dónde se venden los boletos."
                illustration="inbox"
                action={
                  <Link href="/clients/nuevo" className={styles.primary}>
                    Nuevo evento
                  </Link>
                }
              />
            }
          />
        )}
      </Section>
    </div>
  );
}
