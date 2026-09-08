'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { useBranding } from '@/lib/queries';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { ModuleErrorState } from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import styles from '@/components/event-workspace/event-workspace.module.scss';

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
  const brandingQuery = useBranding();

  const url = storefrontUrl(
    brandingQuery.data?.subdomain,
    brandingQuery.data?.customDomain,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Página pública"
        title={event?.title ?? 'Storefront'}
        description="Vista embebida del storefront del tenant (branding org). Aún no hay URL pública por eventId."
        actions={
          <div className={styles.actionsRow}>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer">
                <Button type="button" variant="outline" size="sm">
                  Abrir en pestaña
                </Button>
              </a>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={brandingQuery.isFetching}
              onClick={() => void brandingQuery.refetch()}
            >
              Actualizar
            </Button>
          </div>
        }
      />

      {brandingQuery.isPending ? (
        <div className={moduleStyles.previewFrame}>
          <div className={moduleStyles.previewChrome}>
            <div className={moduleStyles.previewDots} aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <div className={moduleStyles.previewUrlBar}>Cargando branding…</div>
          </div>
          <div className={moduleStyles.previewBody} style={{ padding: '1rem' }}>
            <Skeleton shape="rect" height={420} />
          </div>
        </div>
      ) : brandingQuery.error ? (
        <ModuleErrorState
          title="No se pudo cargar el branding"
          error={brandingQuery.error}
          onRetry={() => void brandingQuery.refetch()}
        />
      ) : !url ? (
        <EmptyState
          title="Sin dominio público configurado"
          description="El branding de la organización no tiene subdomain ni customDomain. Configúralo en Marca."
          illustration="inbox"
          action={
            <Link href="/settings/branding">
              <Button type="button" variant="secondary" size="sm">
                Ir a Marca
              </Button>
            </Link>
          }
        />
      ) : (
        <div className={moduleStyles.previewFrame}>
          <div className={moduleStyles.previewChrome}>
            <div className={moduleStyles.previewDots} aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <div className={moduleStyles.previewUrlBar} title={url}>
              {url}
            </div>
            <a href={url} target="_blank" rel="noreferrer">
              <Button type="button" variant="ghost" size="sm">
                Nueva pestaña
              </Button>
            </a>
          </div>
          <div className={moduleStyles.previewBody}>
            <iframe title={`Storefront — ${event?.title ?? 'evento'}`} src={url} />
          </div>
        </div>
      )}
    </div>
  );
}
