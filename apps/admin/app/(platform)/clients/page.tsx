'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState, type CSSProperties } from 'react';
import { EmptyState, PageHeader, SearchInput, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ClientAvatar } from '@/components/gallery/ClientAvatar';
import { eventArt, eventPhase } from '@/lib/event-art';
import type { EventRow } from '@/lib/platform-api';
import { useEvents } from '@/lib/queries/events';
import { usePlatformClients, type PlatformClientRow } from '@/lib/queries/platform-clients';
import { useLaunchOverview, type LaunchRow } from '@/lib/queries/launch';
import { useServicePlans } from '@/lib/queries/platform-ops';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import styles from './clients.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

/** Sin portada: franja teñida con los colores de la marca del cliente, no un gris igual para todos. */
function brandTint(row: PlatformClientRow): CSSProperties | undefined {
  const t = row.organization.tenantTheme;
  const hex = /^#[0-9a-f]{3,8}$/i;
  const p = t?.primaryColor && hex.test(t.primaryColor) ? t.primaryColor : null;
  if (!p) return undefined;
  const q = t?.secondaryColor && hex.test(t.secondaryColor) ? t.secondaryColor : p;
  return {
    background: `radial-gradient(120% 120% at 20% 0%, rgba(255, 255, 255, 0.75), transparent 55%), linear-gradient(150deg, color-mix(in srgb, ${p} 28%, #f3f5f8), color-mix(in srgb, ${q} 45%, #e6eaef) 80%)`,
  };
}

const LAUNCH_LABEL: Record<LaunchRow['state'], string> = { live: 'En venta', ready: 'Listo para vender', blocked: 'Falta' };

function ClientCard({
  row,
  events,
  plan,
  launch,
}: {
  row: PlatformClientRow;
  events: EventRow[];
  plan?: string;
  launch?: LaunchRow;
}) {
  const live = events.filter((e) => eventPhase(e) === 'current');
  const past = events.filter((e) => eventPhase(e) === 'past');
  const cover = [...live, ...events].map((e) => eventArt(e, 'banner')).find(Boolean) ?? null;
  return (
    <Link href={`/clients/${row.organization.id}`} className={styles.card}>
      <div className={styles.cover}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" width={640} height={208} loading="lazy" />
        ) : (
          <div className={styles.coverEmpty} style={brandTint(row)} />
        )}
      </div>
      <div className={styles.cardBody}>
        <ClientAvatar row={row} />
        <strong className={styles.name}>{row.organization.name}</strong>
        <span className={styles.sub}>
          {/* Si no cabe, el dominio se parte en un punto y no a media palabra. */}
          {(row.organization.tenantTheme?.customDomain || row.hosts.storefront).split('.').map((part, i) => (
            <Fragment key={i}>
              {i > 0 ? <wbr /> : null}
              {i > 0 ? '.' : ''}
              {part}
            </Fragment>
          ))}
        </span>
        {plan ? <span className={styles.plan}>{plan}</span> : null}
        {launch ? (
          <span className={styles.launch} data-state={launch.state}>
            <span className={styles.launchBar} aria-hidden="true">
              <i style={{ width: `${launch.percent}%` }} />
            </span>
            <span className={styles.launchText}>
              <b>{launch.state === 'blocked' && launch.next ? `Falta: ${launch.next}` : LAUNCH_LABEL[launch.state]}</b>
              <span>{launch.percent}%</span>
            </span>
          </span>
        ) : null}
        <span className={styles.stats}>
          <span>
            <b>{live.length}</b> {live.length === 1 ? 'actual' : 'actuales'}
          </span>
          <span>
            <b>{past.length}</b> {past.length === 1 ? 'pasado' : 'pasados'}
          </span>
        </span>
      </div>
    </Link>
  );
}

/** Clientes (13-12-2026): cada promotor con su arte; entras y ves sus eventos. */
export default function PlatformClientsPage() {
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');
  const clientsQuery = usePlatformClients(allowed);
  const eventsQuery = useEvents();
  const plansQuery = useServicePlans(allowed && (role ?? '').toUpperCase() === 'SUPER_ADMIN');
  const planByOrg = useMemo(
    () => new Map((plansQuery.data ?? []).map((p) => [p.organizationId, p.summary])),
    [plansQuery.data],
  );
  const launchQuery = useLaunchOverview(allowed && (role ?? '').toUpperCase() === 'SUPER_ADMIN');
  const launchByOrg = useMemo(
    () => new Map((launchQuery.data ?? []).map((l) => [l.organizationId, l])),
    [launchQuery.data],
  );
  const [query, setQuery] = useState('');
  const rows = clientsQuery.data ?? [];

  const eventsByOrg = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const e of eventsQuery.data ?? []) {
      const id = e.organizationId ?? e.organization?.id;
      if (!id || typeof e.metadata?.archivedAt === 'string') continue;
      map.set(id, [...(map.get(id) ?? []), e]);
    }
    return map;
  }, [eventsQuery.data]);

  const q = query.trim().toLowerCase();
  const visible = rows.filter((r) => !q || r.organization.name.toLowerCase().includes(q));

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Esta sección es para dar de alta y revisar clientes."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={page.page}>
      <PageHeader
        title="Clientes"
        description="Entra a un cliente para ver sus eventos, su marca y sus dominios."
        actions={
          <Link href="/clients/nuevo" className={page.chromeButton}>
            Nuevo cliente
          </Link>
        }
      />
      {rows.length > 6 ? (
        <div className={styles.search}>
          <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar cliente" aria-label="Buscar cliente" />
        </div>
      ) : null}
      {clientsQuery.error ? (
        <QueryError error={clientsQuery.error} onRetry={() => void clientsQuery.refetch()} />
      ) : clientsQuery.isPending ? (
        <div className={styles.grid} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} shape="rect" height={260} delay={i * 40} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aún no hay clientes"
          description="Da de alta el primero con su arte, su promotor y dónde se venden los boletos."
          illustration="inbox"
          action={
            <Link href="/clients/nuevo" className={page.chromeButton}>
              Nuevo cliente
            </Link>
          }
        />
      ) : (
        <div className={styles.grid}>
          {visible.map((row) => (
            <ClientCard
              key={row.organization.id}
              row={row}
              events={eventsByOrg.get(row.organization.id) ?? []}
              plan={planByOrg.get(row.organization.id)}
              launch={launchByOrg.get(row.organization.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
