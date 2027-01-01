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
import { ArteDelEvento } from '@/components/storefront/ArteDelEvento';
import { StorefrontPagePanel } from '@/components/storefront/StorefrontPagePanel';
import { AccountsPanel } from '@/components/platform/AccountsPanel';
import { LogoPanel } from '@/components/platform/LogoPanel';
import { LaunchPanel } from '@/components/platform/LaunchPanel';
import { ServicePlanPanel } from '@/components/platform/ServicePlanPanel';
import { EmailReports } from '@/components/sales/EmailReports';
import { SeasonManager } from '@/components/sales/SeasonManager';
import { AssistantPanel } from '@/components/platform/AssistantPanel';
import { useEvents } from '@/lib/queries/events';
import { usePlatformClient, useSetMarketplaceListed, useSetStorefrontOnline, useUpdatePlatformClient } from '@/lib/queries/platform-clients';
import page from '@/components/gallery/page.module.scss';
import bar from '@/components/event-workspace/event-bar.module.scss';
import workspace from '@/components/event-workspace/event-workspace.module.scss';
import styles from './client-detail.module.scss';
import { EmailText } from '@/components/EmailText';

const PANEL_HOST = 'admin.experiencebt.com.mx';
const TAQUILLA_HOST = 'taquilla.experiencebt.com.mx';
const HEX = /^#[0-9a-f]{6}$/i;

type Colors = { primaryColor: string; secondaryColor: string; accentColor: string };

/**
 * La ficha se parte en apartados (Adam, 16-12-2026: limpia, formal, cada cosa en su lugar). Antes era una sola
 * página de más de seis pantallas en celular. Los apartados siguen montados al cambiar: lo escrito no se pierde.
 */
const TABS = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'pagina', label: 'Página' },
  { id: 'marca', label: 'Marca' },
  { id: 'contrato', label: 'Plan' },
  { id: 'equipo', label: 'Equipo' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Enlaces viejos y los del tablero de lanzamiento (`#marca`, `#equipo`…) abren el apartado correcto. */
function tabFromHash(hash: string): TabId | null {
  const h = hash.replace(/^#/, '');
  if (!h) return null;
  if (h.startsWith('pagina')) return 'pagina';
  if (h === 'ventas' || h === 'abonos' || h === 'reportes') return 'ventas';
  if (h === 'marca' || h === 'dominios') return 'marca';
  if (h === 'modalidad' || h === 'contrato' || h === 'asistente') return 'contrato';
  if (h === 'equipo') return 'equipo';
  if (h === 'eventos' || h === 'resumen') return 'resumen';
  return null;
}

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
  const marketplace = useSetMarketplaceListed(orgId);
  const row = clientQuery.data;
  const theme = row?.organization.tenantTheme;

  const events = useMemo(
    () => (eventsQuery.data ?? []).filter((e) => (e.organizationId ?? e.organization?.id) === orgId),
    [eventsQuery.data, orgId],
  );
  const [tab, setTab] = useState<TabId>('resumen');
  // Abonos y reportes se piden hasta que se abre su apartado; después siguen montados como los demás.
  const [salesOpened, setSalesOpened] = useState(false);
  if (tab === 'ventas' && !salesOpened) setSalesOpened(true);
  // Confirmación en su lugar para sacar o volver a publicar la página (sin ventana del navegador).
  const [confirming, setConfirming] = useState(false);
  const ready = Boolean(row && theme);
  useEffect(() => {
    if (!ready) return;
    const sync = () => {
      const next = tabFromHash(window.location.hash);
      if (!next) return;
      setTab(next);
      const id = window.location.hash.slice(1);
      window.setTimeout(() => {
        const el = document.getElementById(id) ?? document.getElementById('apartados');
        el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 80);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [ready]);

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

  if (clientQuery.error && !clientQuery.data) {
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
    setConfirming(false);
    try {
      await storefront.mutateAsync(offline);
      toast.success(offline ? 'Página de boletos publicada otra vez.' : 'Página de boletos fuera de internet.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la página de boletos.');
    }
  };

  const listed = row.marketplace?.listed === true;
  const toggleListed = async () => {
    try {
      await marketplace.mutateAsync(!listed);
      toast.success(listed ? 'Sus eventos ya no salen en la app.' : 'Sus eventos ya salen en la app ExperienceBT.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la app.');
    }
  };

  return (
    <div className={`${page.page} ebt-fields`}>
      <header className={bar.bar}>
        <ClientAvatar row={row} size={56} />
        <div className={bar.text}>
          <Link href="/clients" className={bar.back}>
            Clientes
          </Link>
          <h1>{row.organization.name}</h1>
          <p className={bar.meta}>
            <span className={bar.status} data-tone={offline ? 'draft' : 'live'}>
              {offline ? 'Página fuera de internet' : 'Página en línea'}
            </span>
            <span>
              <EmailText value={saleHost} />
            </span>
            <span>
              <EmailText value={row.organization.email} />
            </span>
          </p>
        </div>
        <div className={bar.actions}>
          <Link href={`/clients/${orgId}/importar`}>Importar datos</Link>
          <a href={`https://${saleHost}`} target="_blank" rel="noreferrer">
            Ver página
            <ShellIcon name="external" size={14} />
          </a>
        </div>
      </header>

      <div id="apartados" className={`${workspace.subnav} ${styles.tabs}`} role="tablist" aria-label="Apartados del cliente">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className={workspace.subnavLink}
            onClick={() => {
              setTab(t.id);
              window.history.replaceState(null, '', `#${t.id}`);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const i = TABS.findIndex((x) => x.id === tab);
              const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!;
              setTab(next.id);
              window.history.replaceState(null, '', `#${next.id}`);
              document.getElementById(`tab-${next.id}`)?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="panel-resumen" role="tabpanel" aria-labelledby="tab-resumen" hidden={tab !== 'resumen'} className={styles.tabPanel}>
      <LaunchPanel orgId={orgId} saleHost={saleHost} />

      <section className={styles.block} aria-labelledby="eventos">
        <div className={page.panelHead}>
          <h2 id="eventos">Eventos</h2>
          <Link href={`/clients/${orgId}/evento`} className={page.ghostButton}>
            Nuevo evento
          </Link>
        </div>
        {eventsQuery.error && !eventsQuery.data ? (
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
      </div>

      <div id="panel-ventas" role="tabpanel" aria-labelledby="tab-ventas" hidden={tab !== 'ventas'} className={styles.tabPanel}>
        {salesOpened ? (
          <>
            <SeasonManager organizationId={orgId} />
            <EmailReports organizationId={orgId} />
          </>
        ) : null}
      </div>

      <div id="panel-pagina" role="tabpanel" aria-labelledby="tab-pagina" hidden={tab !== 'pagina'} className={styles.tabPanel}>
        <ArteDelEvento orgId={orgId} />
        <StorefrontPagePanel orgId={orgId} saleHost={saleHost} />
      </div>

      <div id="panel-marca" role="tabpanel" aria-labelledby="tab-marca" hidden={tab !== 'marca'} className={styles.tabPanel}>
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
            {dirty ? (
              <button
                type="button"
                className={page.ghostButton}
                onClick={() =>
                  setColors({
                    primaryColor: theme.primaryColor,
                    secondaryColor: theme.secondaryColor,
                    accentColor: theme.accentColor || theme.secondaryColor,
                  })
                }
              >
                Deshacer
              </button>
            ) : null}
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
              {confirming ? null : (
                <button
                  type="button"
                  className={`${page.ghostButton} ${styles.hostAction}`}
                  disabled={storefront.isPending}
                  onClick={() => setConfirming(true)}
                >
                  {storefront.isPending ? 'Guardando…' : offline ? 'Volver a publicar' : 'Sacar de internet'}
                </button>
              )}
            </li>
            {confirming ? (
              <li className={styles.confirm} role="alertdialog" aria-label="Confirmar">
                <span>
                  <b>{offline ? `¿Volver a publicar ${saleHost}?` : `¿Sacar ${saleHost} de internet?`}</b>
                  <small>
                    {offline
                      ? 'La página de boletos se abre otra vez para el público.'
                      : 'La página de boletos deja de abrir. El panel, los registros y los reportes se quedan. Se puede volver a publicar.'}
                  </small>
                </span>
                <span className={styles.confirmActions}>
                  <button type="button" className={page.ghostButton} autoFocus onClick={() => setConfirming(false)}>
                    Cancelar
                  </button>
                  <button type="button" className={page.chromeButton} onClick={() => void toggleStorefront()}>
                    {offline ? 'Sí, publicar' : 'Sí, sacar'}
                  </button>
                </span>
              </li>
            ) : null}
            <li>
              <ShellIcon name="events" size={16} className={styles.hostIcon} data-tone="blue" />
              <span>
                <b>App ExperienceBT</b>
                <small>
                  {!listed
                    ? 'Sus eventos no salen en la app'
                    : offline
                      ? 'Encendida, pero no salen mientras la página esté fuera de internet'
                      : 'Sus eventos salen junto a los de los demás clientes'}
                </small>
              </span>
              <button
                type="button"
                className={`${page.ghostButton} ${styles.hostAction}`}
                disabled={marketplace.isPending}
                onClick={() => void toggleListed()}
              >
                {marketplace.isPending ? 'Guardando…' : listed ? 'Quitar de la app' : 'Mostrar en la app'}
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
        <section className={page.panel} aria-labelledby="logotipo">
          <div className={page.panelHead}>
            <h2 id="logotipo">Logotipo</h2>
            <p>Sale en el menú de su página de venta y en su panel.</p>
          </div>
          <LogoPanel orgId={row.organization.id} logoUrl={theme.logoUrl || row.organization.logoUrl || null} />
        </section>
      </div>

      <div id="panel-contrato" role="tabpanel" aria-labelledby="tab-contrato" hidden={tab !== 'contrato'} className={styles.tabPanel}>
        <div id="modalidad" className={`${page.panel} ${styles.anchor}`}>
          <ServicePlanPanel orgId={orgId} />
        </div>
        <div id="asistente" className={`${page.panel} ${styles.anchor}`}>
          <AssistantPanel orgId={orgId} />
        </div>
      </div>

      <div id="panel-equipo" role="tabpanel" aria-labelledby="tab-equipo" hidden={tab !== 'equipo'} className={styles.tabPanel}>
        <div id="equipo" className={`${page.panel} ${styles.anchor}`}>
          <AccountsPanel orgId={orgId} clientName={row.organization.name} />
        </div>
      </div>
    </div>
  );
}
