'use client';

import type { ReactNode } from 'react';
import { Button, EmptyState } from '@boletera/ui';
import { HttpError } from '@/lib/http';

export function QueryLoading({
  label = 'Cargando información…',
}: {
  label?: string;
}) {
  return (
    // Color del tema (capataz ronda 11: #737373 daba 3.96:1 en oscuro) y sin «…» al final.
    <div role="status" aria-live="polite" style={{ padding: '2rem', color: 'var(--bl-text-secondary, #5b616b)' }}>
      {label.replace(/(…|\.\.\.)$/, '')}
    </div>
  );
}

export function QueryError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const message =
    error instanceof HttpError || error instanceof Error
      ? error.message
      : 'No se pudo cargar la información.';
  return (
    <div role="alert">
      <EmptyState
        title="No se pudo cargar"
        description={message}
        illustration="error"
        tone="danger"
        action={
          onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

export function QueryEmpty({
  title = 'Sin información',
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return <EmptyState title={title} description={description} action={action} illustration="inbox" />;
}

export function QueryState<T>({
  data,
  isPending,
  error,
  onRetry,
  isEmpty,
  children,
}: {
  data: T | undefined;
  isPending: boolean;
  error: unknown;
  onRetry?: () => void;
  isEmpty: (value: T) => boolean;
  children: (value: T) => ReactNode;
}) {
  if (isPending) return <QueryLoading />;
  if (error) return <QueryError error={error} onRetry={onRetry} />;
  if (data === undefined || isEmpty(data)) return <QueryEmpty />;
  return children(data);
}
