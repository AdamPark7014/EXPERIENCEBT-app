'use client';

import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { Button } from '@boletera/ui';
import { NetworkError, ServerError } from '@/lib/http';
import styles from '@/app/(platform)/shell.module.scss';

/** Lo que está en pantalla y ya no se pudo actualizar: sin red queda en pausa; con la API caída queda en error. */
function outdated(query: Query): boolean {
  const { data, status, error, fetchStatus } = query.state;
  if (data === undefined || query.getObserversCount() === 0) return false;
  if (fetchStatus === 'paused') return true;
  return status === 'error' && (error instanceof NetworkError || error instanceof ServerError);
}

/**
 * Sin esto, con la red o la API caídas el panel seguía enseñando las ventas de hace rato como si fueran las de ahora.
 */
export function StaleDataNotice() {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const since = useRef(0);

  const subscribe = useCallback((notify: () => void) => cache.subscribe(notify), [cache]);
  const read = useCallback(() => {
    const times = cache.getAll().filter(outdated).map((query) => query.state.dataUpdatedAt);
    // Mientras se reintenta deja de haber error por un instante; el aviso espera la respuesta para no parpadear.
    if (times.length) since.current = Math.min(...times);
    else if (!cache.getAll().some((q) => q.getObserversCount() > 0 && q.state.fetchFailureCount > 0)) since.current = 0;
    return since.current;
  }, [cache]);
  const at = useSyncExternalStore(subscribe, read, () => 0);
  if (!at) return null;

  const when = new Date(at);
  const today = when.toDateString() === new Date().toDateString();
  const time = when.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  const text = today ? `a las ${time}` : `el ${when.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}, ${time}`;

  return (
    <div className={styles.staleNotice} role="status">
      <p>
        <b>Sin conexión.</b> Lo que ves se actualizó {text}
      </p>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => void client.refetchQueries({ type: 'active', predicate: outdated })}
      >
        Reintentar
      </Button>
    </div>
  );
}
