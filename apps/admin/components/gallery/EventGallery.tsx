'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { EmptyState, SearchInput, SegmentedControl, Skeleton } from '@boletera/ui';
import type { EventRow } from '@/lib/platform-api';
import { PHASE_LABEL, eventPhase, isOnSale, type EventPhase } from '@/lib/event-art';
import { EventArtCard } from './EventArtCard';
import { EventPreview } from './EventPreview';
import { EventTable, type EventMoney } from './EventTable';
import styles from './gallery.module.scss';

const ORDER: EventPhase[] = ['current', 'draft', 'past', 'archived'];

type Props = {
  events: readonly EventRow[];
  loading?: boolean;
  showClient?: boolean;
  emptyAction?: React.ReactNode;
  /** Primera tarjeta «+ Crear evento» en Actuales, como Arta. */
  createHref?: string;
  /** Cobrado por evento, para la vista de lista. */
  moneyByEvent?: ReadonlyMap<string, EventMoney>;
  canPrice?: boolean;
  canSell?: boolean;
};

type View = 'list' | 'art';
const VIEW_KEY = 'ebt.events.view';
/** La vista que eligió la persona en este equipo; sin elección, la lista con su venta. */
function readView(): View {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'art' ? 'art' : 'list';
  } catch {
    return 'list';
  }
}

/** La vista previa solo cabe junto a la lista en pantallas de laptop en adelante; abajo de eso el renglón abre el evento. */
const WIDE = '(min-width: 1200px)';
const onWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** Cartelera: actuales, borradores, pasados y archivados, cada uno con su arte. */
export function EventGallery({ events, loading = false, showClient = false, emptyAction, createHref, moneyByEvent, canPrice, canSell }: Props) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>(() => (typeof window === 'undefined' ? 'list' : readView()));
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pickView = (next: View) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Sin almacenamiento (modo privado) la elección dura lo que dure la página.
    }
  };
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

  // Sin elección, el primero que se está vendiendo: es del que hay algo que ver.
  const selected = visible.find((e) => e.id === selectedId) ?? visible.find((e) => isOnSale(e)) ?? visible[0];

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
        <div className={styles.tools}>
        <SegmentedControl<View>
          label="Cómo ver los eventos"
          options={[
            { value: 'list', label: 'Lista' },
            { value: 'art', label: 'Carteles' },
          ]}
          value={view}
          onValueChange={pickView}
        />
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
      </div>
      {visible.length === 0 ? (
        <p className={styles.none}>Nada coincide con «{query}».</p>
      ) : view === 'list' ? (
        <div className={styles.list} data-preview={wide || undefined}>
          <EventTable
            events={visible}
            moneyByEvent={moneyByEvent}
            showClient={showClient}
            canPrice={canPrice && !wide}
            canSell={canSell && !wide}
            label={PHASE_LABEL[phase]}
            selectedId={wide ? selected?.id : undefined}
            onSelect={wide ? (e) => setSelectedId(e.id) : undefined}
          />
          {wide && selected ? <EventPreview event={selected} canPrice={canPrice} canSell={canSell} /> : null}
        </div>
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
