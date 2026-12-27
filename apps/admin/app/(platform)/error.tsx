'use client';

import { useEffect } from 'react';
import { EmptyState } from '@boletera/ui';
import page from '@/components/gallery/page.module.scss';

/** Si una pantalla falla, el menú sigue ahí. Recargar también trae la versión nueva después de una subida. */
export default function PlatformError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <EmptyState
      role="alert"
      headingLevel="h2"
      title="No se pudo abrir esta pantalla"
      description="Tus datos están a salvo. Vuelve a cargarla; si sigue igual, avísanos."
      hints={error.digest ? [`Referencia: ${error.digest}`] : undefined}
      illustration="error"
      tone="danger"
      action={
        <button type="button" className={page.chromeButton} onClick={() => window.location.reload()}>
          Volver a cargar
        </button>
      }
      secondaryAction={
        <a href="/dashboard" className={page.ghostButton}>
          Ir al inicio
        </a>
      }
    />
  );
}
