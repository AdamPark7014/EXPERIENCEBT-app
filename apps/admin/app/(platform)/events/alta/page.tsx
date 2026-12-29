'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ClientAvatar } from '@/components/gallery/ClientAvatar';
import { usePlatformClients } from '@/lib/queries/platform-clients';
import page from '@/components/gallery/page.module.scss';
import styles from './alta.module.scss';

/**
 * «Nuevo evento» desde Eventos (consola de la plataforma): primero de quién es. Un toque al cliente lleva a la
 * alta del evento con fecha, funciones, recinto y boletos; si es un cliente nuevo, primero su alta.
 */
export default function PickClientForEventPage() {
  const clients = usePlatformClients();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = clients.data ?? [];
    return q ? list.filter((r) => `${r.organization.name} ${r.organization.slug}`.toLowerCase().includes(q)) : list;
  }, [clients.data, query]);

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Nuevo evento"
        description="¿De qué cliente es? Si es alguien nuevo, primero dalo de alta."
        actions={
          <Link href="/clients/nuevo" className={page.chromeButton}>
            Cliente nuevo
          </Link>
        }
      />
      {clients.error && !clients.data ? (
        <QueryError error={clients.error} onRetry={() => void clients.refetch()} />
      ) : clients.isPending ? (
        <div className={styles.list}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={64} />
          ))}
        </div>
      ) : (clients.data ?? []).length === 0 ? (
        <EmptyState
          title="Aún no hay clientes"
          description="Da de alta al cliente y después su evento."
          illustration="seats"
          action={
            <Link href="/clients/nuevo" className={page.chromeButton}>
              Dar de alta un cliente
            </Link>
          }
        />
      ) : (
        <>
          {(clients.data ?? []).length > 6 ? (
            <input
              className={styles.search}
              type="search"
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          ) : null}
          <ul className={styles.list}>
            {rows.map((r) => (
              <li key={r.organization.id}>
                <Link href={`/clients/${r.organization.id}/evento`} className={styles.row}>
                  <ClientAvatar row={r} size={40} />
                  <span className={styles.name}>
                    <strong>{r.organization.name}</strong>
                    <small>{r.organization.slug}</small>
                  </span>
                  <span className={styles.go} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
