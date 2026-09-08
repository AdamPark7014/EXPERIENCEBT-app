'use client';

import { Button, EmptyState, Skeleton } from '@boletera/ui';
import styles from './modules.module.scss';

export function ModuleTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className={styles.skeletonStack} aria-busy="true" aria-label="Cargando">
      <Skeleton shape="rect" height={40} />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} shape="rect" height={36} />
      ))}
    </div>
  );
}

export function ModuleErrorState({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <EmptyState
      title={title}
      description={
        error instanceof Error ? error.message : 'No se pudo completar la consulta.'
      }
      illustration="error"
      tone="danger"
      action={
        onRetry ? (
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        ) : undefined
      }
    />
  );
}
