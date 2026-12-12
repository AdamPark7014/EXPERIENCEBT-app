'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Modal,
  PageHeader,
  Section,
  type DataTableColumn,
} from '@boletera/ui';
import { DomainManager, DomainPurchase } from '@/components/ai-studio/DomainManager';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useAiStudioStatus } from '@/lib/queries/ai-studio';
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
  const studio = useAiStudioStatus();
  const [managing, setManaging] = useState<{ id: string; name: string } | null>(null);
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
      {
        key: 'manage',
        header: '',
        width: 130,
        render: (row) => (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setManaging({ id: row.id, name: row.orgName })}
          >
            Administrar
          </Button>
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
        description="Subdominios por cliente: alta de DNS, rutas con certificado, vigencia (hasta el fin del evento, una fecha o indefinida) y compra de dominios, sin entrar a Squarespace ni a Cloudflare."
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
              <h2>Automatización</h2>
              <p>
                DNS: {studio.data?.domains.dnsProvider ?? 'sin proveedor (manual)'} · Rutas:{' '}
                {studio.data?.domains.routesWriter ? 'automáticas' : 'manuales'} · IP:{' '}
                {studio.data?.domains.edgeIp ?? '—'}
              </p>
            </div>
          </div>
          {studio.data?.domains.registrar ? <DomainPurchase /> : (
            <p className={styles.muted}>
              Para comprar dominios desde aquí falta CLOUDFLARE_ACCOUNT_ID en el servidor.
            </p>
          )}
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
            <li>Rutas nuevas en archivos de Traefik (file provider), no en labels.</li>
            <li>La ruta se escribe hasta que el DNS ya apunta al servidor.</li>
            <li>Al vencer, se quita primero la ruta y luego el DNS.</li>
          </ul>
          <div className={styles.linkRow}>
            <Link href="/clients">Clientes</Link>
          </div>
        </aside>
      </div>

      <Modal
        open={Boolean(managing)}
        onClose={() => setManaging(null)}
        title={managing ? `Dominios · ${managing.name}` : 'Dominios'}
        size="lg"
      >
        {managing ? <DomainManager orgId={managing.id} /> : null}
      </Modal>
    </div>
  );
}
