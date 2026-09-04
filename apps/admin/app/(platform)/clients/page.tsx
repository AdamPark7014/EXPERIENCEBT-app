'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  Section,
  type DataTableColumn,
} from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useCreatePlatformClient,
  usePlatformClients,
  type EventHosts,
  type PlatformClientRow,
} from '@/lib/queries/platform-clients';
import { useSession } from '@/lib/use-session';
import styles from './clients.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

/** UI hint root — keep in sync with API default PLATFORM_EVENT_ROOT (.com.mx). */
const EVENT_ROOT_HINT = 'experiencebt.com.mx';

type CreateForm = {
  name: string;
  slug: string;
  email: string;
  country: string;
  primaryColor: string;
  secondaryColor: string;
};

type DnsChecklist = {
  slug: string;
  hosts: EventHosts;
};

const EMPTY_FORM: CreateForm = {
  name: '',
  slug: '',
  email: '',
  country: 'MX',
  primaryColor: '',
  secondaryColor: '',
};

const HOST_LABELS: { key: keyof EventHosts; label: string }[] = [
  { key: 'storefront', label: 'Storefront' },
  { key: 'boxoffice', label: 'Taquilla' },
  { key: 'manager', label: 'Manager' },
];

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
  const { role, can } = useSession();
  const toast = useToast();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');

  const clientsQuery = usePlatformClients(allowed);
  const createClient = useCreatePlatformClient();
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM);
  const [dnsChecklist, setDnsChecklist] = useState<DnsChecklist | null>(null);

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
            <span>{row.organization.email}</span>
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

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiado`);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    const slug = form.slug.trim().toLowerCase();
    const email = form.email.trim().toLowerCase();
    if (!name || !slug || !email) {
      toast.error('Nombre, slug y email son obligatorios');
      return;
    }
    try {
      const result = await createClient.mutateAsync({
        name,
        slug,
        email,
        country: form.country.trim() || 'MX',
        ...(form.primaryColor.trim() ? { primaryColor: form.primaryColor.trim() } : {}),
        ...(form.secondaryColor.trim()
          ? { secondaryColor: form.secondaryColor.trim() }
          : {}),
      });
      setDnsChecklist({ slug: result.organization.slug, hosts: result.hosts });
      toast.success(
        `Cliente ${result.organization.slug} creado · DNS pendiente en Hetzner`,
      );
      setForm(EMPTY_FORM);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el cliente');
    }
  }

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
        description="Organizaciones PROMOTER y sus tres hostnames de evento (storefront, taquilla, manager)."
        breadcrumbs={[
          { label: 'Plataforma', href: '/platform' },
          { label: 'Clientes' },
        ]}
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
          title="Clientes con tema"
          description="Orgs que ya tienen TenantTheme (subdomain / customDomain)."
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
              maxHeight={520}
              empty={
                <EmptyState
                  title="Sin clientes"
                  description="Crea el primero con el formulario. Ops añadirá los registros DNS A en Hetzner."
                  illustration="inbox"
                />
              }
            />
          )}
        </Section>

        <aside className={styles.sideColumn}>
          <div className={styles.card}>
            <form className={styles.formGrid} onSubmit={(e) => void onSubmit(e)}>
              <div className={styles.cardHead}>
                <div>
                  <h2>Alta de cliente</h2>
                  <p>Crea Organization + TenantTheme. Sin archivos Traefik.</p>
                </div>
              </div>
              <Input
                label="Nombre"
                requiredMark
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
              <Input
                label="Slug del evento"
                requiredMark
                required
                hint={`→ ${form.slug.trim() || 'slug'}.${EVENT_ROOT_HINT}`}
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
              />
              <Input
                label="Email de contacto"
                type="email"
                requiredMark
                required
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              />
              <div className={styles.fieldRow}>
                <Input
                  label="País"
                  value={form.country}
                  onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
                />
                <Input
                  label="Color primario"
                  placeholder="#171717"
                  value={form.primaryColor}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                  }
                />
              </div>
              <Input
                label="Color secundario"
                placeholder="#737373"
                value={form.secondaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, secondaryColor: e.target.value }))
                }
              />
              <p className={styles.hint}>
                Tras el alta, ops apunta los tres hosts (A → Hetzner). Traefik/ACME no se
                generan desde este panel.
              </p>
              <Button type="submit" loading={createClient.isPending} loadingLabel="Creando…">
                Crear cliente
              </Button>
            </form>
          </div>

          {dnsChecklist ? (
            <div className={styles.card} role="status">
              <div className={styles.cardHead}>
                <div>
                  <h2>Checklist DNS · {dnsChecklist.slug}</h2>
                  <p>Copiá los tres hosts y creá registros A → Hetzner.</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void copyText(
                      'Hosts',
                      HOST_LABELS.map(({ key }) => dnsChecklist.hosts[key]).join('\n'),
                    )
                  }
                >
                  Copiar los 3
                </Button>
              </div>
              <ol className={styles.dnsList}>
                {HOST_LABELS.map(({ key, label }) => (
                  <li key={key} className={styles.dnsItem}>
                    <div className={styles.dnsMeta}>
                      <span className={styles.dnsLabel}>{label}</span>
                      <code className={styles.dnsHost}>{dnsChecklist.hosts[key]}</code>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void copyText(label, dnsChecklist.hosts[key])}
                    >
                      Copiar
                    </Button>
                  </li>
                ))}
              </ol>
              <p className={styles.hint}>
                Labels Traefik / ACME son manuales — no hay automatización GoDaddy ni
                generación de routers desde este panel.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDnsChecklist(null)}
              >
                Cerrar checklist
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
