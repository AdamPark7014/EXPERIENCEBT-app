'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { useBranding } from '@/lib/queries';
import { useAdminSurface } from '@/lib/admin-surface';
import { eventArt } from '@/lib/event-art';
import { EmailText } from '@/components/EmailText';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { ModuleErrorState } from '@/components/event-workspace/modules';
import page from '@/components/gallery/page.module.scss';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';

function storefrontUrl(
  subdomain: string | undefined,
  customDomain: string | null | undefined,
): string | null {
  if (customDomain) {
    const host = customDomain.replace(/^https?:\/\//, '');
    return `https://${host}`;
  }
  if (subdomain) {
    return `https://${subdomain}.experiencebt.com.mx`;
  }
  return null;
}

export default function EventPublicPagePage() {
  const { event } = useEventWorkspace();
  const { mode } = useAdminSurface();
  const [artBroken, setArtBroken] = useState(false);
  const orgId = event?.organization?.id ?? event?.organizationId ?? null;
  const brandingQuery = useBranding(orgId);
  const url = storefrontUrl(brandingQuery.data?.subdomain, brandingQuery.data?.customDomain);
  const host = url?.replace(/^https:\/\//, '') ?? null;
  const art = event ? eventArt(event as Parameters<typeof eventArt>[0], 'banner') : null;

  return (
    <div className={page.page}>
      <PageHeader bordered={false} headingLevel={2} title="Página de venta" description="Lo que ve el público para comprar." />

      {brandingQuery.isPending ? (
        <Skeleton shape="rect" height={260} />
      ) : brandingQuery.error ? (
        <ModuleErrorState
          title="No se pudo cargar la página de venta"
          error={brandingQuery.error}
          onRetry={() => void brandingQuery.refetch()}
        />
      ) : !url || !host ? (
        <EmptyState
          title="Todavía sin dominio de venta"
          description="Cuando el cliente tenga su dominio, aquí aparece su página."
          illustration="inbox"
          action={
            mode === 'platform' && orgId ? (
              <Link href={`/clients/${orgId}`}>
                <Button type="button" variant="secondary" size="sm">
                  Ir al cliente
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        // La tienda no se deja incrustar (X-Frame-Options): en lugar de un marco vacío, una tarjeta que la abre.
        <a href={url} target="_blank" rel="noreferrer" className={moduleStyles.storeCard}>
          {/* Ventana de navegador: la barra con la dirección real y el cartel del evento como vista previa. */}
          <span className={moduleStyles.storeCardBar} aria-hidden="true">
            <span className={moduleStyles.storeCardDots}>
              <i />
              <i />
              <i />
            </span>
            <span className={moduleStyles.storeCardUrl}>{host}</span>
          </span>
          {art && !artBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" width={1280} height={480} className={moduleStyles.storeCardArt} onError={() => setArtBroken(true)} />
          ) : (
            <span className={moduleStyles.storeCardStage} aria-hidden="true">
              <b>{event?.title ?? 'Página de venta'}</b>
            </span>
          )}
          <span className={moduleStyles.storeCardFoot}>
            <span className={moduleStyles.storeCardBody}>
              <strong>{event?.title ?? 'Página de venta'}</strong>
              <span className={moduleStyles.storeCardHost}>
                <EmailText value={host} />
              </span>
            </span>
            <span className={moduleStyles.storeCardCta}>Abrir página ↗</span>
          </span>
        </a>
      )}
    </div>
  );
}
