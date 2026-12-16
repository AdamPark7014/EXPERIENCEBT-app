'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { QueryError } from '@/components/QueryStates';
import { ClientAvatar } from '@/components/gallery/ClientAvatar';
import { EventGallery } from '@/components/gallery/EventGallery';
import { ShellIcon } from '@/components/shell/icons';
import { StorefrontPagePanel } from '@/components/storefront/StorefrontPagePanel';
import { AccountsPanel } from '@/components/platform/AccountsPanel';
import { LaunchPanel } from '@/components/platform/LaunchPanel';
import { ServicePlanPanel } from '@/components/platform/ServicePlanPanel';
import { eventArt, eventPhase } from '@/lib/event-art';
import { useEvents } from '@/lib/queries/events';
import { usePlatformClient, useSetStorefrontOnline, useUpdatePlatformClient } from '@/lib/queries/platform-clients';
import page from '@/components/gallery/page.module.scss';
import styles from './client-detail.module.scss';
import { EmailText } from '@/components/EmailText';

const PANEL_HOST = 'admin.experiencebt.com.mx';
const TAQUILLA_HOST = 'taquilla.experiencebt.com.mx';
const HEX = /^#[0-9a-f]{6}$/i;

type Colors = { primaryColor: string; secondaryColor: string; accentColor: string };

/**
 * Ficha del cliente (13-12-2026): su arte, sus eventos actuales y pasados,
 * su marca y dónde vende. Cliente → eventos → evento.
 */
export default function ClientDetailPage() {
  const toast = useToast();
  const { orgId } = useParams<{ orgId: string }>();
  const clientQuery = usePlatformClient(orgId);
  const eventsQuery = useEvents();
  const update = useUpdatePlatformClient(orgId);
  const storefront = useSetStorefrontOnline(orgId);
  const row = clientQuery.data;
  const theme = row?.organization.tenantTheme;

  const events = useMemo(
    () => (eventsQuery.data ?? []).filter((e) => (e.organizationId ?? e.organization?.id) === orgId),
    [eventsQuery.data, orgId],
  );
  const cover = useMemo(() => {
    const live = events.filter((e) => eventPhase(e) === 'current');
    return [...live, ...events].map((e) => eventArt(e, 'banner')).find(Boolean) ?? null;
  }, [events]);

  const [colors, setColors] = useState<Colors | null>(null);
  useEffect(() => {
    if (theme && !colors) {
      setColors({
        primaryColor: theme.primaryColor,
        secondaryColor: theme.secondaryColor,
        accentColor: theme.accentColor || theme.secondaryColor,
      });
    }
  }, [theme, colors]);

  if (clientQuery.error) {
    return (
      <div className={page.page}>
        <QueryError error={clientQuery.error} onRetry={() => void clientQuery.refetch()} />
      </div>
    );
  }
  if (!row || !theme) {
    return (
      <div className={page.page} aria-busy="true">
        <Skeleton shape="rect" height={220} />
        <Skeleton shape="rect" height={300} delay={60} />
      </div>
    );
  }

  const saleHost = theme.customDomain || row.hosts.storefront;
  const dirty =
    colors &&
    (colors.primaryColor !== theme.primaryColor ||
      colors.secondaryColor !== theme.secondaryColor ||
      colors.accentColor !== (theme.accentColor || theme.secondaryColor));
  const valid = colors && HEX.test(colors.primaryColor) && HEX.test(colors.secondaryColor) && HEX.test(colors.accentColor);

  const saveColors = async () => {
    if (!colors || !valid) return;
    try {
      await update.mutateAsync(colors);
      toast.success('Colores guardados. El panel del promotor ya los usa.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar los colores.');
    }
  };

  const offline = row.storefront?.offline === true;
  const toggleStorefront = async () => {
    const question = offline
      ? `¿Volver a publicar ${saleHost}? La página de boletos se abre otra vez.`
      : `¿Sacar ${saleHost} de internet? La página de boletos deja de abrir. El admin, los registros y los reportes se quedan.`;
    if (!window.confirm(question)) return;
    try {
      await storefront.mutateAsync(offline);
      toast.success(offline ? 'Página de boletos publicada otra vez.' : 'Página de boletos fuera de internet.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la página de boletos.');
    }
  };

  return (
    <div className={page.page}>
      <Link href="/clients" className={styles.back}>
        <ShellIcon name="chevronRight" size={14} className={styles.backIcon} />
        Clientes
      </Link>

      <header className={styles.hero}>
        <div className={styles.heroArt} aria-hidden="true">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" />
          ) : null}
        </div>
        <div className={styles.heroBody}>
          <ClientAvatar row={row} size={88} />
          <div className={styles.heroText}>
            <h1>{row.organization.name}</h1>
            <p><EmailText value={row.organization.email} /></p>
          </div>
          <div className={styles.heroActions}>
            <a className={page.chromeButton} href={`https://${saleHost}`} target="_blank" rel="noreferrer">
              <ShellIcon name="external" size={16} />
              Ver su página
            </a>
            <Link className={page.ghostButton} href={`/clients/${orgId}/importar`}>
              <ShellIcon name="upload" size={16} />
              Importar datos
            </Link>
          </div>
        </div>
      </header>

      <LaunchPanel orgId={orgId} saleHost={saleHost} />

      <section className={styles.block} aria-labelledby="eventos">
        <h2 id="eventos" className={page.sectionTitle}>
          Eventos
        </h2>
        {eventsQuery.error ? (
          <QueryError error={eventsQuery.error} onRetry={() => void eventsQuery.refetch()} />
        ) : (
          <EventGallery
            events={events}
            loading={eventsQuery.isPending}
            createHref={`/clients/${orgId}/evento`}
            emptyAction={
              <Link href={`/clients/${orgId}/evento`} className={page.chromeButton}>
                Nuevo evento
              </Link>
            }
          />
        )}
      </section>

      <StorefrontPagePanel orgId={orgId} saleHost={saleHost} />

      <div className={styles.twoCol}>
        <section className={page.panel} aria-labelledby="marca">
          <div className={page.panelHead}>
            <h2 id="marca">Marca</h2>
            <p>Lo que ve el promotor al entrar a su panel.</p>
          </div>
          {colors ? (
            <div className={styles.colors}>
              {(
                [
                  ['primaryColor', 'Principal'],
                  ['secondaryColor', 'Secundario'],
                  ['accentColor', 'Acento'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className={styles.color}>
                  <input
                    type="color"
                    value={HEX.test(colors[key]) ? colors[key] : '#000000'}
                    onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
                    aria-label={`Color ${label.toLowerCase()}`}
                  />
                  <span>
                    <b>{label}</b>
                    <code>{colors[key].toUpperCase()}</code>
                  </span>
                </label>
              ))}
            </div>
          ) : null}
          <div className={styles.preview} style={{ background: colors?.primaryColor }}>
            <ClientAvatar row={row} size={40} />
            <span style={{ color: '#fff' }}>{theme.wordmark || row.organization.name}</span>
            <span className={styles.previewChip} style={{ background: colors?.accentColor }} />
          </div>
          <div className={styles.rowEnd}>
            <button
              type="button"
              className={page.chromeButton}
              disabled={!dirty || !valid || update.isPending}
              onClick={() => void saveColors()}
            >
              {update.isPending ? 'Guardando…' : 'Guardar colores'}
            </button>
          </div>
        </section>

        <section className={page.panel} aria-labelledby="dominios">
          <div className={page.panelHead}>
            <h2 id="dominios">Dónde vende</h2>
            <p>Una dirección por uso, sin duplicados.</p>
          </div>
          <ul className={styles.hosts}>
            <li>
              <ShellIcon name="external" size={16} className={styles.hostIcon} data-tone="teal" />
              <span>
                <b>Venta de boletos</b>
                <a href={`https://${saleHost}`} target="_blank" rel="noreferrer">
                  {saleHost}
                </a>
                {offline ? (
                  <small className={styles.offline}>Fuera de internet: no abre; los datos siguen aquí</small>
                ) : theme.customDomain ? (
                  <small>Dominio propio</small>
                ) : (
                  <small>Subdominio de ExperienceBT</small>
                )}
              </span>
              <button
                type="button"
                className={`${page.chromeButton} ${styles.hostAction}`}
                disabled={storefront.isPending}
                onClick={() => void toggleStorefront()}
              >
                {storefront.isPending ? 'Guardando…' : offline ? 'Volver a publicar' : 'Sacar de internet'}
              </button>
            </li>
            <li>
              <ShellIcon name="home" size={16} className={styles.hostIcon} data-tone="blue" />
              <span>
                <b>Panel del promotor</b>
                <span>{PANEL_HOST}</span>
                <small>Entra con su correo y ve solo lo suyo</small>
              </span>
            </li>
            <li>
              <ShellIcon name="channels" size={16} className={styles.hostIcon} data-tone="sky" />
              <span>
                <b>Taquilla</b>
                <span>{TAQUILLA_HOST}</span>
                <small>La misma para todos los eventos</small>
              </span>
            </li>
          </ul>
        </section>
      </div>

      <div id="modalidad" className={styles.anchor}>
        <ServicePlanPanel orgId={orgId} />
      </div>

      <div id="equipo" className={styles.anchor}>
        <AccountsPanel orgId={orgId} clientName={row.organization.name} />
      </div>
    </div>
  );
}
