'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader } from '@boletera/ui';
import { useBranding } from '@/lib/queries';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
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
          url ? (
            <a href={url} target="_blank" rel="noreferrer">
              <Button type="button" variant="outline" size="sm">
                Abrir en pestaña
              </Button>
            </a>
          ) : null
        }
      />

      {brandingQuery.isPending ? (
        <EmptyState
          title="Cargando branding…"
          description="Consultando GET /admin/branding."
          illustration="inbox"
        />
      ) : brandingQuery.error ? (
        <EmptyState
          title="No se pudo cargar el branding"
          description={
            brandingQuery.error instanceof Error
              ? brandingQuery.error.message
              : 'Error en /admin/branding.'
          }
          illustration="error"
          tone="danger"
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
        <div className={styles.iframeShell}>
          <iframe title={`Storefront — ${event?.title ?? 'evento'}`} src={url} />
        </div>
      )}
    </div>
  );
}
