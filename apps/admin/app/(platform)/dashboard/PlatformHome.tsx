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
    hint: 'Organizaciones y temas de marca',
    icon: 'building',
  },
  {
    href: '/tenants',
    label: 'Tenants',
    hint: 'Subdominios y slugs por cliente',
    icon: 'platform',
  },
  {
    href: '/themes',
    label: 'Temas',
    hint: 'Colores, logos y marca',
    icon: 'branding',
  },
  {
    href: '/domains',
    label: 'Dominios',
    hint: 'Storefront, manager y taquilla',
    icon: 'external',
  },
  {
    href: '/audit',
    label: 'Auditoría',
    hint: 'Bitácora de la organización activa',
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
        title="Operaciones de plataforma"
        description="Panel corporativo para aprovisionar clientes, tenants y dominios. No es el manager de un evento."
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
            <span>Con dominio propio</span>
          </div>
          <div className={styles.stat}>
            <strong>{rows.length * 3}</strong>
            <span>Hosts de evento</span>
          </div>
        </div>
      )}

      <Section
        title="Áreas de trabajo"
        description="Atajos a las subdivisiones listas. Facturación SaaS y equipo de plataforma se ocultan hasta que existan."
      >
        <ul className={styles.hubGrid} aria-label="Áreas de plataforma">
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
            <h2>Despliegue</h2>
            <p>
              Vista previa en admin-preview. Los DNS de admin., apex, demo y panel
              no se cambian desde este panel.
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
