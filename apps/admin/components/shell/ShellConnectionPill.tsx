'use client';

import { memo } from 'react';
import { StatusDot, Tooltip } from '@boletera/ui';
import { usePastEventWindow } from '@/lib/event-window';
import { useConnectionStatus, type ConnectionTone } from './use-connection-status';
import styles from '@/app/(platform)/shell.module.scss';

function toneToStatus(tone: ConnectionTone): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (tone) {
    case 'online':
      return 'success';
    case 'connecting':
      return 'neutral';
    case 'error':
      return 'danger';
    case 'offline':
    default:
      return 'neutral';
  }
}

function LiveConnectionPill({ onlyIfNotable }: { onlyIfNotable: boolean }) {
  const connection = useConnectionStatus();
  // En vivo o conectando no piden nada de la persona: solo el punto (el detalle sale al pasar el ratón).
  const quiet = connection.tone === 'online' || connection.tone === 'connecting';

  if (quiet && onlyIfNotable) return null;

  return (
    <Tooltip content={connection.detail} placement="bottom">
      <div
        className={`${styles.statusPill} ${styles[`statusPill_${connection.tone}`]} ${quiet ? styles.statusQuiet : ''}`}
        role="status"
        aria-live="polite"
        aria-label={connection.detail}
      >
        <StatusDot tone={toneToStatus(connection.tone)} pulse={connection.tone === 'connecting'} />
        {quiet ? null : <span>{connection.label}</span>}
      </div>
    </Tooltip>
  );
}

/**
 * Evento terminado (Adam, 13-12-2026): nada de «En línea» ni «Reconectando»; ni se abre el tiempo real.
 */
function ShellConnectionPillComponent({ onlyIfNotable = false }: { onlyIfNotable?: boolean }) {
  const past = usePastEventWindow();
  if (past) {
    return (
      <div className={`${styles.statusPill} ${styles.statusPill_offline}`} role="status" aria-label={`Evento terminado el ${past.dates}`}>
        <StatusDot tone="neutral" />
        <span>Evento terminado</span>
      </div>
    );
  }
  return <LiveConnectionPill onlyIfNotable={onlyIfNotable} />;
}

export const ShellConnectionPill = memo(ShellConnectionPillComponent);
