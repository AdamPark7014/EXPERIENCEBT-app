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

type ThemeRow = {
  id: string;
  orgName: string;
  subdomain: string | null;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  customDomain: string | null;
};

export default function ThemesPage() {
  const { allowed } = usePlatformOpsAccess();
  const clientsQuery = usePlatformClients(allowed);
  const rows = useMemo<ThemeRow[]>(() => {
    return (clientsQuery.data ?? [])
      .map((row: PlatformClientRow) => {
        const theme = row.organization.tenantTheme;
        if (!theme) return null;
        return {
          id: theme.id,
          orgName: row.organization.name,
          subdomain: theme.subdomain,
          primaryColor: theme.primaryColor,
          secondaryColor: theme.secondaryColor,
          logoUrl: theme.logoUrl,
          customDomain: theme.customDomain,
        };
      })
      .filter((row): row is ThemeRow => Boolean(row));
  }, [clientsQuery.data]);

  const columns = useMemo<DataTableColumn<ThemeRow>[]>(
    () => [
      {
        key: 'org',
        header: 'Cliente',
        width: 200,
        sortValue: (row) => row.orgName,
        render: (row) => <strong>{row.orgName}</strong>,
      },
      {
        key: 'colors',
        header: 'Colores',
        width: 160,
        render: (row) => (
          <div className={styles.swatchRow}>
            <span
              className={styles.swatch}
              style={{ background: row.primaryColor }}
              title={row.primaryColor}
            />
            <span
              className={styles.swatch}
              style={{ background: row.secondaryColor }}
              title={row.secondaryColor}
            />
            <span className={styles.muted}>
              {row.primaryColor} / {row.secondaryColor}
            </span>
          </div>
        ),
      },
      {
        key: 'subdomain',
        header: 'Subdomain',
        width: 120,
        sortValue: (row) => row.subdomain ?? '',
        render: (row) => (
          <Badge tone="neutral" variant="soft" size="sm">
            {row.subdomain ?? '—'}
          </Badge>
        ),
      },
      {
        key: 'logo',
        header: 'Logo',
        width: 100,
        render: (row) => (
          <span className={styles.muted}>{row.logoUrl ? 'Sí' : 'Sin logo'}</span>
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
        title="Temas"
        description="TenantTheme por cliente (colores, logo, subdomain). Edición rica sigue en Marca del organizador."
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
          title="Temas publicados"
          description="Lectura desde platform clients. No inventa assets ni credenciales."
        >
          {clientsQuery.isPending && rows.length === 0 ? (
            <QueryLoading label="Cargando temas…" />
          ) : clientsQuery.error ? (
            <QueryError
              error={clientsQuery.error}
              onRetry={() => void clientsQuery.refetch()}
            />
          ) : (
            <DataTable
              label="Temas de clientes"
              columns={columns}
              data={rows}
              rowKey={(row) => row.id}
              loading={clientsQuery.isPending}
              maxHeight={520}
              empty={
                <EmptyState
                  title="Sin temas"
                  description="Al crear un cliente se genera TenantTheme con colores por defecto."
                  illustration="inbox"
                />
              }
            />
          )}
        </Section>

        <aside className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Alcance</h2>
              <p>
                Este panel es inventario de plataforma. El editor de marca del
                evento vive en manager bajo Configuración → Marca.
              </p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <Link href="/clients">Alta de cliente</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
