'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, SearchInput } from '@boletera/ui';
import { ModuleIcon } from '@/components/shell/ModuleIcon';
import { ShellIcon } from '@/components/shell/icons';
import { getModules, getModulesByArea, type NavItemDef } from '@/components/shell/nav-config';
import { useShellPrefs } from '@/components/shell/use-shell-prefs';
import { isGateOnlyRole, isSalesRole } from '@/lib/access-ops';
import { useAdminSurface } from '@/lib/admin-surface';
import { eventStatusText } from '@/lib/event-art';
import { http } from '@/lib/http';
import { useActiveEvents, usePlatformClients } from '@/lib/queries';
import type { OrderRow } from '@/lib/queries/orders';
import { queryKeys } from '@/lib/query-keys';
import { useSession } from '@/lib/use-session';
import { shortFolio } from '../orders/_components/OrdersTable';
import { NextEvent } from './NextEvent';
import styles from './modulos.module.scss';

type Hit = { href: string; icon: NavItemDef['icon']; title: string; detail: string };

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Todos los módulos de este perfil en una pantalla: buscador, favoritos y áreas (Adam, 28-12-2026).
 * El buscador también encuentra eventos, clientes y compras, para llegar en un paso.
 */
export default function ModulesPage() {
  const router = useRouter();
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const { favorites, toggleFavorite, isFavorite } = useShellPrefs();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const q = plain(useDeferredValue(query).trim());

  const modules = useMemo(() => getModules(mode, role), [mode, role]);
  const areas = useMemo(() => getModulesByArea(mode, role), [mode, role]);
  const pinned = favorites
    .map((href) => modules.find((item) => item.href === href))
    .filter((item): item is NavItemDef => Boolean(item));

  const sales = isSalesRole(role);
  const events = useActiveEvents();
  const clients = usePlatformClients(mode === 'platform');
  const orders = useQuery({
    queryKey: queryKeys.orders.list({ q, scope: 'modulos' }),
    queryFn: ({ signal }) => http<OrderRow[]>(`/admin/orders?limit=6&q=${encodeURIComponent(q)}`, { signal }),
    enabled: sales && q.length >= 3,
  });

  const foundModules = useMemo(
    () =>
      q
        ? modules.filter((item) => plain([item.label, item.blurb, ...(item.keywords ?? [])].join(' ')).includes(q))
        : [],
    [modules, q],
  );
  const hits: { title: string; items: Hit[] }[] = q
    ? [
        {
          title: 'Eventos',
          items: isGateOnlyRole(role)
            ? []
            : (events.data ?? [])
                .filter((event) => plain(`${event.title} ${event.venue?.name ?? ''}`).includes(q))
                .slice(0, 6)
                .map((event) => ({
                  href: `/events/${event.id}`,
                  icon: 'events' as const,
                  title: event.title,
                  detail: [event.venue?.name, eventStatusText(event)].filter(Boolean).join(' · '),
                })),
        },
        {
          title: 'Clientes',
          items: (clients.data ?? [])
            .filter((row) => plain(row.organization.name).includes(q))
            .slice(0, 6)
            .map((row) => ({
              href: `/clients/${row.organization.id}`,
              icon: 'building' as const,
              title: row.organization.name,
              detail: 'Cliente',
            })),
        },
        {
          title: 'Compras',
          items: (orders.data ?? []).map((order) => ({
            href: `/orders/${order.id}`,
            icon: 'orders' as const,
            title: order.buyerName || shortFolio(order.publicId),
            detail: `${shortFolio(order.publicId)} · ${order.event.title}`,
          })),
        },
      ].filter((group) => group.items.length > 0)
    : [];
  const first = foundModules[0]?.href ?? hits[0]?.items[0]?.href;
  const searching = sales && q.length >= 3 && orders.isPending;

  const tile = (item: NavItemDef) => {
    const favorite = isFavorite(item.href);
    const body = (
      <>
        <ModuleIcon name={item.icon} size={44} />
        <span className={styles.copy}>
          <strong>{item.label}</strong>
          <span>{item.blurb}</span>
        </span>
      </>
    );
    return (
      <li key={item.href}>
        {editing ? (
          <button
            type="button"
            className={styles.tile}
            aria-pressed={favorite}
            aria-label={favorite ? `Quitar ${item.label} de favoritos` : `Poner ${item.label} en favoritos`}
            onClick={() => toggleFavorite(item.href)}
          >
            {body}
            <span className={styles.star} data-on={favorite || undefined}>
              <ShellIcon name={favorite ? 'starFilled' : 'star'} size={18} />
            </span>
          </button>
        ) : (
          <Link href={item.href} className={styles.tile}>
            {body}
          </Link>
        )}
      </li>
    );
  };

  const section = (title: string, items: readonly NavItemDef[]) =>
    items.length === 0 ? null : (
      <section key={title} className={styles.area} aria-label={title}>
        <h2>{title}</h2>
        <ul className={styles.grid}>{items.map(tile)}</ul>
      </section>
    );

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>Módulos</h1>
        <form
          role="search"
          className={styles.search}
          onSubmit={(event) => {
            event.preventDefault();
            if (first) router.push(first);
          }}
        >
          <SearchInput
            value={query}
            onValueChange={setQuery}
            inputSize="lg"
            label="Buscar en el panel"
            placeholder={
              mode === 'platform'
                ? 'Cliente, evento, folio o persona'
                : sales
                  ? 'Evento, folio o persona'
                  : 'Módulo o evento'
            }
          />
        </form>
        {q ? null : (
          <Button type="button" variant="outline" aria-pressed={editing} onClick={() => setEditing((on) => !on)}>
            {editing ? 'Listo' : 'Elegir favoritos'}
          </Button>
        )}
      </header>

      {q ? (
        <>
          {section('Módulos', foundModules)}
          {hits.map((group) => (
            <section key={group.title} className={styles.area} aria-label={group.title}>
              <h2>{group.title}</h2>
              <ul className={styles.results}>
                {group.items.map((hit) => (
                  <li key={hit.href}>
                    <Link href={hit.href}>
                      <ModuleIcon name={hit.icon} size={32} />
                      <span className={styles.copy}>
                        <strong>{hit.title}</strong>
                        <span>{hit.detail}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className={styles.note} role="status">
            {searching
              ? 'Buscando en las compras…'
              : orders.isError
                ? 'No se pudo buscar en las compras. Intenta de nuevo.'
                : foundModules.length === 0 && hits.length === 0
                  ? `Nada coincide con «${query.trim()}».`
                  : ''}
          </p>
        </>
      ) : (
        <>
          {editing ? (
            <p className={styles.note}>Toca los que más usas: salen primero aquí y se quedan en el menú.</p>
          ) : (
            <>
              {events.data ? <NextEvent events={events.data} /> : null}
              {section('Favoritos', pinned)}
            </>
          )}
          {areas.map((area) =>
            section(
              area.label,
              editing ? area.items : area.items.filter((item) => !pinned.includes(item)),
            ),
          )}
        </>
      )}
    </div>
  );
}
