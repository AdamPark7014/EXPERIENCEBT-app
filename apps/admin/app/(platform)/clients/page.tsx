'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import {
  DEFAULT_CLIENT_BRAND,
  EVENT_TEMPLATES,
  getEventTemplate,
  type EventTemplateId,
} from '@boletera/shared';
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

<<<<<<< HEAD
const PLATFORM_ROLES = new Set(['SUPER_ADMIN']);
=======
const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

type CreateForm = {
  name: string;
  slug: string;
  email: string;
  country: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  wordmark: string;
  supportEmail: string;
  eventTemplate: EventTemplateId;
};

const EMPTY_FORM: CreateForm = {
  name: '',
  slug: '',
  email: '',
  country: 'MX',
  primaryColor: DEFAULT_CLIENT_BRAND.primaryColor,
  secondaryColor: DEFAULT_CLIENT_BRAND.secondaryColor,
  accentColor: DEFAULT_CLIENT_BRAND.accentColor,
  wordmark: '',
  supportEmail: '',
  eventTemplate: 'haunt_slots',
};
>>>>>>> cursor/event-personalize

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
        key: 'template',
        header: 'Plantilla',
        width: 120,
        render: (row) => (
          <span className={styles.muted}>
            {row.organization.tenantTheme?.eventTemplate ?? '—'}
          </span>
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

<<<<<<< HEAD
=======
  function applyTemplate(id: EventTemplateId) {
    const pack = getEventTemplate(id);
    setForm((prev) => ({
      ...prev,
      eventTemplate: id,
      ...(prev.wordmark ? {} : { wordmark: pack.eventTitle.toUpperCase() }),
    }));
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
        primaryColor: form.primaryColor.trim() || DEFAULT_CLIENT_BRAND.primaryColor,
        secondaryColor: form.secondaryColor.trim() || DEFAULT_CLIENT_BRAND.secondaryColor,
        accentColor: form.accentColor.trim() || DEFAULT_CLIENT_BRAND.accentColor,
        wordmark: (form.wordmark.trim() || name).toUpperCase(),
        supportEmail: (form.supportEmail.trim() || email).toLowerCase(),
        eventTemplate: form.eventTemplate,
        heroMode: getEventTemplate(form.eventTemplate).heroMode,
      });
      toast.success(
        `Cliente ${result.organization.slug} creado · DNS pendiente en Hetzner`,
      );
      setForm(EMPTY_FORM);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el cliente');
    }
  }

>>>>>>> cursor/event-personalize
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
<<<<<<< HEAD
        description="Organizaciones PROMOTER con TenantTheme y tres hostnames (storefront, taquilla, manager)."
=======
        description="Organizaciones PROMOTER con TenantTheme personalizado y plantilla de evento."
>>>>>>> cursor/event-personalize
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

<<<<<<< HEAD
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
=======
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

        <aside className={styles.card}>
          <form className={styles.formGrid} onSubmit={(e) => void onSubmit(e)}>
            <div className={styles.cardHead}>
              <div>
                <h2>Alta de cliente</h2>
                <p>Organization + TenantTheme + plantilla haunt/concierto.</p>
              </div>
            </div>

            <fieldset className={styles.templateFieldset}>
              <legend>Plantilla de evento</legend>
              <div className={styles.templateChoices}>
                {EVENT_TEMPLATES.map((pack) => (
                  <label
                    key={pack.id}
                    className={
                      form.eventTemplate === pack.id
                        ? styles.templateChoiceActive
                        : styles.templateChoice
                    }
                  >
                    <input
                      type="radio"
                      name="eventTemplate"
                      value={pack.id}
                      checked={form.eventTemplate === pack.id}
                      onChange={() => applyTemplate(pack.id)}
                    />
                    <strong>{pack.label}</strong>
                    <span>{pack.blurb}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <Input
              label="Nombre"
              requiredMark
              required
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  name: e.target.value,
                  ...(prev.wordmark ? {} : { wordmark: e.target.value.toUpperCase() }),
                }))
              }
            />
            <Input
              label="Slug del evento"
              requiredMark
              required
              hint={`→ ${form.slug.trim() || 'slug'}.experiencebt.com.mx`}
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
            <Input
              label="Wordmark"
              value={form.wordmark}
              onChange={(e) => setForm((prev) => ({ ...prev, wordmark: e.target.value }))}
            />
            <Input
              label="Email de soporte"
              type="email"
              hint="Si vacío, usa el email de contacto"
              value={form.supportEmail}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, supportEmail: e.target.value }))
              }
            />
            <div className={styles.fieldRow}>
              <Input
                label="País"
                value={form.country}
                onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
              />
              <Input
                label="Primario"
                value={form.primaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                }
              />
            </div>
            <div className={styles.fieldRow}>
              <Input
                label="Secundario"
                value={form.secondaryColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, secondaryColor: e.target.value }))
                }
              />
              <Input
                label="Accent"
                value={form.accentColor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, accentColor: e.target.value }))
                }
              />
            </div>
            <p className={styles.hint}>
              Tras el alta, ops apunta los tres hosts (A → Hetzner). El organizador
              afina la marca en Configuración → Marca.
            </p>
            <Button type="submit" loading={createClient.isPending} loadingLabel="Creando…">
              Crear cliente
            </Button>
          </form>
        </aside>
      </div>
>>>>>>> cursor/event-personalize
    </div>
  );
}
