'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, SearchInput, Skeleton } from '@boletera/ui';
import type { EventRow } from '@/lib/platform-api';
import { PHASE_LABEL, eventPhase, type EventPhase } from '@/lib/event-art';
import { EventArtCard } from './EventArtCard';
import styles from './gallery.module.scss';

const ORDER: EventPhase[] = ['current', 'draft', 'past', 'archived'];

type Props = {
  events: readonly EventRow[];
  loading?: boolean;
  showClient?: boolean;
  emptyAction?: React.ReactNode;
  /** Primera tarjeta «+ Crear evento» en Actuales, como Arta. */
  createHref?: string;
};

/** Cartelera: actuales, borradores, pasados y archivados, cada uno con su arte. */
export function EventGallery({ events, loading = false, showClient = false, emptyAction, createHref }: Props) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const now = Date.now();
    const map = new Map<EventPhase, EventRow[]>();
    for (const e of events) {
      const phase = eventPhase(e, now);
      map.set(phase, [...(map.get(phase) ?? []), e]);
    }
    // Actuales: lo más próximo primero. Pasados: lo más reciente primero.
    map.get('current')?.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    map.get('draft')?.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    map.get('past')?.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    return map;
  }, [events]);

  const available = ORDER.filter((p) => (groups.get(p)?.length ?? 0) > 0);
  const [picked, setPicked] = useState<EventPhase | null>(null);
  const phase: EventPhase = picked && available.includes(picked) ? picked : (available[0] ?? 'current');

  const q = query.trim().toLowerCase();
  const visible = (groups.get(phase) ?? []).filter(
    (e) =>
      !q ||
      e.title.toLowerCase().includes(q) ||
      e.organization?.name.toLowerCase().includes(q) ||
      e.venue?.name.toLowerCase().includes(q),
  );

  if (loading && events.length === 0) {
    return (
      <div className={styles.grid} aria-busy="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} shape="rect" height={320} delay={i * 40} />
        ))}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <EmptyState
        title="Aún no hay eventos"
        description="Cuando des de alta uno aparece aquí con su arte."
        illustration="inbox"
        action={emptyAction}
      />
    );
  }

  return (
    <div className={styles.gallery}>
      <div className={styles.toolbar}>
        <div className={styles.tabs} role="tablist" aria-label="Eventos">
          {available.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={p === phase}
              className={styles.tab}
              onClick={() => setPicked(p)}
            >
              {PHASE_LABEL[p]}
              <span className={styles.tabCount}>{groups.get(p)?.length ?? 0}</span>
            </button>
          ))}
        </div>
        {events.length > 6 ? (
          <div className={styles.search}>
            <SearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar evento, cliente o recinto"
              aria-label="Buscar eventos"
            />
          </div>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <p className={styles.none}>Nada coincide con «{query}».</p>
      ) : (
        <div className={styles.grid}>
          {createHref && (phase === 'current' || phase === 'draft') && !q ? (
            <Link href={createHref} className={styles.create}>
              <span className={styles.createIcon} aria-hidden="true">
                +
              </span>
              Crear evento
            </Link>
          ) : null}
          {visible.map((e, i) => (
            <EventArtCard key={e.id} event={e} showClient={showClient} priority={i < 3} />
          ))}
        </div>
      )}
    </div>
  );
}
