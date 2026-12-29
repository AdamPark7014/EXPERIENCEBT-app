'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, SearchInput, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import page from '@/components/gallery/page.module.scss';
import { placeOf, useVenueCatalog } from '@/lib/queries/venue-catalog';
import { useSession } from '@/lib/use-session';
import styles from './recintos.module.scss';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Recintos listos para elegir al crear un evento: uno por lugar, en su versión más reciente. */
export default function CatalogVenuesPage() {
  const { role, can } = useSession();
  const allowed = (role ?? '').toUpperCase() === 'SUPER_ADMIN' && can('tenant:manage');
  const list = useVenueCatalog(allowed);
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return (list.data ?? [])
      .filter((v) => {
        const text = plain([v.name, v.address, v.city, v.state].filter(Boolean).join(' '));
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }, [list.data, query]);

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Aquí se cuidan los planos que usan todos los clientes."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={page.page}>
      <PageHeader bordered={false}
        title="Recintos"
        description="Al crear un evento eliges uno y trae su dirección, zonas y aforo."
      />
      <div className={styles.tools}>
        <div className={styles.search}>
          <SearchInput value={query} onValueChange={setQuery} placeholder="Nombre o ciudad" aria-label="Buscar recinto" />
        </div>
        {list.data ? (
          <span className={styles.count} role="status">
            {rows.length === 1 ? '1 recinto' : `${rows.length} recintos`}
          </span>
        ) : null}
      </div>

      {list.error && !list.data ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <div className={styles.loading} aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} shape="rect" height={76} delay={i * 40} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          title={query ? 'Ningún recinto coincide' : 'Aún no hay recintos'}
          description={query ? 'Prueba con otra palabra o con la ciudad.' : 'Aparecerán aquí cuando se carguen.'}
          illustration="search"
        />
      ) : (
        <ul className={styles.grid}>
          {rows.map((v) => (
            <li key={v.id}>
              <Link href={`/recintos/${v.id}`} className={styles.card}>
                <span className={styles.name}>{v.name}</span>
                <span className={styles.place}>
                  {placeOf(v) || 'Sin ciudad'}
                </span>
                <span className={styles.cap}>
                  <b>{v.totalCapacity.toLocaleString('es-MX')}</b> lugares
                </span>
                <i className={styles.chevron} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
