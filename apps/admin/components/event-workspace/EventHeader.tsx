'use client';

import Link from 'next/link';
import { EventThumb } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';
import { useToast } from '@/components/Toast/ToastProvider';
import { useAdminSurface } from '@/lib/admin-surface';
import { eventArt, formatEventDate, isFreeEvent, statusLabel } from '@/lib/event-art';
import { useBranding } from '@/lib/queries';
import { usePublishDraft } from '@/lib/queries/events';
import { useEventReport } from '@/lib/queries/event-report';
import { useSession } from '@/lib/use-session';
import { useSaleStatusText } from '@/lib/use-sale-state';
import { useEventWorkspace } from './EventWorkspaceContext';
import styles from './event-bar.module.scss';

function storeUrl(subdomain?: string, customDomain?: string | null): string | null {
  if (customDomain) return `https://${customDomain.replace(/^https?:\/\//, '')}`;
  return subdomain ? `https://${subdomain}.experiencebt.com.mx` : null;
}

/**
 * Encabezado del evento (26-12-2026): cartel chico, nombre, estado y fecha en un renglón, igual en todas las secciones.
 * La portada de 300 px empujaba las cifras fuera de la pantalla y cambiaba de alto al pasar de una sección a otra.
 */
export function EventHeader() {
  const { eventId, event } = useEventWorkspace();
  const { mode } = useAdminSurface();
  const { can } = useSession();
  const toast = useToast();
  const report = useEventReport(eventId);
  const r = report.data;
  const info = r?.event;
  const org = r?.organization ?? event?.organization ?? null;
  const status = info?.status ?? event?.status ?? null;
  const saleText = useSaleStatusText(eventId, status);
  // El enlace de venta sale de la marca del cliente; quien no la administra no la puede leer.
  const branding = useBranding(can('tenant:manage') ? (org?.id ?? event?.organizationId ?? null) : null);
  const url = storeUrl(branding.data?.subdomain, branding.data?.customDomain);

  const title = info?.title ?? event?.title ?? 'Evento';
  const startsAt = info?.startsAt ?? event?.startsAt ?? null;
  const place = info?.venue ? [info.venue.name, info.venue.city].filter(Boolean).join(', ') : (event?.venue?.name ?? null);
  const artSource = info ?? (event && 'image' in event ? event : null);
  const art = artSource ? eventArt(artSource as Parameters<typeof eventArt>[0]) : null;
  const platform = mode === 'platform';
  const back = platform && org ? { href: `/clients/${org.id}`, label: org.name } : { href: '/events', label: 'Eventos' };
  const statusText = saleText ?? (status ? statusLabel(status) : '');
  const live = statusText === 'A la venta';

  const draft = status?.toUpperCase() === 'DRAFT';
  const publish = usePublishDraft(eventId);

  async function publishNow() {
    try {
      await publish.mutateAsync();
      toast.success('Publicado. Ya aparece en tu página y la venta abre en la fecha que le pusiste.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo publicar el evento');
    }
  }

  async function copyLink() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Enlace de venta copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  }

  return (
    <header className={styles.bar}>
      <EventThumb title={title} src={art} className={styles.art} />
      <div className={styles.text}>
        <Link href={back.href} className={styles.back}>
          {back.label}
        </Link>
        <h1>{title}</h1>
        <p className={styles.meta}>
          {status ? (
            <span className={styles.status} data-tone={live ? 'live' : status.toUpperCase() === 'DRAFT' ? 'draft' : 'wait'}>
              {statusText}
            </span>
          ) : null}
          {startsAt ? <span>{formatEventDate(startsAt, info?.endsAt ?? null)}</span> : null}
          {place ? <span>{place}</span> : null}
          {r && isFreeEvent(r) ? <span>{r.registration ? 'Registro gratuito' : 'Evento gratuito'}</span> : null}
        </p>
      </div>
      {draft && can('event:write') ? (
        <button type="button" className={styles.publish} disabled={publish.isPending} onClick={() => void publishNow()}>
          {publish.isPending ? 'Publicando…' : 'Publicar evento'}
        </button>
      ) : null}
      {url && !draft ? (
        <div className={styles.actions}>
          <button type="button" onClick={() => void copyLink()}>
            Copiar enlace
          </button>
          <a href={url} target="_blank" rel="noreferrer">
            Ver página
            <ShellIcon name="external" size={14} />
          </a>
        </div>
      ) : null}
    </header>
  );
}
