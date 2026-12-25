'use client';

import { eventStatusText } from '@/lib/event-art';
import { useMemo, useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useActiveEvents } from '@/lib/queries';
import { ShellIcon } from '@/components/shell/icons';
import { eventWorkspaceHref } from './event-nav';
import styles from './event-workspace.module.scss';

type EventSwitcherProps = {
  currentEventId: string;
  /** Keep the same section when switching events. */
  sectionSegment?: string;
  compact?: boolean;
  /** `sidebar` = chrome oscuro; `surface` = contenido claro. */
  variant?: 'sidebar' | 'surface';
};

export function EventSwitcher({
  currentEventId,
  sectionSegment = '',
  compact = false,
  variant = 'sidebar',
}: EventSwitcherProps) {
  const router = useRouter();
  const { data: events = [], isPending, error } = useActiveEvents();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const current = useMemo(
    () => events.find((e) => e.id === currentEventId),
    [currentEventId, events],
  );

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label = current?.title ?? (isPending ? 'Cargando…' : 'Evento');

  function select(eventId: string) {
    setOpen(false);
    if (eventId === currentEventId) return;
    router.push(eventWorkspaceHref(eventId, sectionSegment));
  }

  return (
    <div
      className={styles.switcher}
      ref={rootRef}
      data-compact={compact ? 'true' : undefined}
      data-variant={variant}
    >
      <button
        type="button"
        className={styles.switcherTrigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Cambiar de evento"
        disabled={Boolean(error) || events.length === 0}
        onClick={() => setOpen((v) => !v)}
        title={compact ? label : undefined}
      >
        <span className={styles.switcherIcon}>
          <ShellIcon name="events" size={16} />
        </span>
        {!compact ? (
          <>
            <span className={styles.switcherText}>
              <span className={styles.switcherEyebrow}>Evento</span>
              <span className={styles.switcherTitle}>{label}</span>
            </span>
            <ShellIcon name="chevronDown" size={14} />
          </>
        ) : null}
      </button>

      {open ? (
        <ul className={styles.switcherMenu} role="listbox" aria-label="Eventos autorizados">
          {events.map((event) => {
            const active = event.id === currentEventId;
            return (
              <li key={event.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={active ? styles.switcherOptionActive : styles.switcherOption}
                  onClick={() => select(event.id)}
                >
                  <span className={styles.switcherOptionTitle}>{event.title}</span>
                  <span className={styles.switcherOptionMeta}>
                    {eventStatusText(event)}
                    {event.startsAt
                      ? ` · ${new Date(event.startsAt).toLocaleDateString('es-MX', {
                          day: 'numeric',
                          month: 'short',
                          timeZone: 'America/Mexico_City',
                        })}`
                      : ''}
                  </span>
                </button>
              </li>
            );
          })}
          {events.length === 0 && !isPending ? (
            <li className={styles.switcherEmpty}>No hay eventos en esta organización.</li>
          ) : null}
          {error ? (
            <li className={styles.switcherEmpty} role="alert">
              No se pudo cargar la lista de eventos.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
