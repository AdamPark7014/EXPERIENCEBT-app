'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { accountRoleLabel, isWorkRole } from '@boletera/shared';
import { Button, EmptyState, Input } from '@boletera/ui';
import { OrderQrCards } from '@/components/OrderQrCards';
import { SiteHeader } from '@/components/SiteHeader';
import { API_BASE, errorMessage } from '@/lib/api';
import { authHeaders, clearSession, getStoredUser, getToken, type AuthUser } from '@/lib/auth';
import { groupReceived, type ReceivedGroup, type ReceivedPasses } from '@/lib/dynamic-qr';
import {
  calendarParts,
  dateTime,
  eventoTerminado,
  fechaDelEvento,
  isoDateAttr,
  money,
  orderStatusLabel,
  plural,
  rangoDeDias,
  timeOfDay,
} from '@/lib/format';
import type {
  OrderListItem,
  OrderTicket,
  TicketTransfer,
  TicketTransferInbox,
} from '@/lib/storefront-types';
import styles from './cuenta.module.scss';

type TabId = 'boletos' | 'historial' | 'transferencias' | 'perfil';

type OwnedTicket = OrderTicket & {
  id: string;
  eventTitle: string;
  orderPublicId: string;
};

type Toast = { type: 'ok' | 'err'; text: string };

const TABS: { id: TabId; label: string }[] = [
  { id: 'boletos', label: 'Boletos' },
  { id: 'historial', label: 'Historial' },
  { id: 'transferencias', label: 'Transferir' },
  { id: 'perfil', label: 'Perfil' },
];

const TRANSFER_STATUS_LABEL: Readonly<Record<string, string>> = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptada',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
  COMPLETED: 'Completada',
};

function transferStatusLabel(status: string): string {
  return TRANSFER_STATUS_LABEL[status] ?? status;
}

function seatLabel(t: OrderTicket): string | null {
  const parts = [
    t.section,
    t.row ? `Fila ${t.row}` : null,
    t.seatNumber ? `Asiento ${t.seatNumber}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

function ticketCount(order: OrderListItem): number {
  const fromTickets =
    order.items?.reduce((sum, item) => sum + (item.tickets?.length ?? 0), 0) ?? 0;
  if (fromTickets > 0) return fromTickets;
  return order.items?.reduce((sum, item) => sum + (item.quantity ?? 0), 0) ?? 0;
}

function orderTickets(order: OrderListItem): OrderTicket[] {
  return order.items?.flatMap((item) => item.tickets ?? []) ?? [];
}

export default function CuentaPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [sentTransfers, setSentTransfers] = useState<TicketTransfer[]>([]);
  const [receivedTransfers, setReceivedTransfers] = useState<TicketTransfer[]>([]);
  const [received, setReceived] = useState<ReceivedGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('boletos');
  const [transferCode, setTransferCode] = useState('');
  const [transferForm, setTransferForm] = useState({ ticketId: '', toEmail: '', message: '' });
  const [sendBusy, setSendBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = useCallback((type: Toast['type'], text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const headers = authHeaders();
      const [ordersRes, transfersRes, passesRes] = await Promise.all([
        fetch(`${API_BASE}/orders/mine`, { headers, cache: 'no-store' }),
        fetch(`${API_BASE}/tickets/transfer/mine`, { headers, cache: 'no-store' }),
        // Si falla, la cuenta abre igual con lo demás.
        fetch(`${API_BASE}/tickets/transfer/received-passes`, { headers, cache: 'no-store' }).catch(() => null),
      ]);

      if (ordersRes.status === 401 || transfersRes.status === 401) {
        clearSession();
        router.replace('/login?next=/cuenta');
        return;
      }

      if (!ordersRes.ok) {
        throw new Error('No pudimos cargar tus órdenes. Inténtalo de nuevo.');
      }

      const ordersData = (await ordersRes.json()) as OrderListItem[];
      setOrders(Array.isArray(ordersData) ? ordersData : []);

      setReceived(passesRes?.ok ? groupReceived((await passesRes.json()) as ReceivedPasses) : []);

      if (transfersRes.ok) {
        const inbox = (await transfersRes.json()) as TicketTransferInbox;
        setSentTransfers(Array.isArray(inbox.sent) ? inbox.sent : []);
        setReceivedTransfers(Array.isArray(inbox.received) ? inbox.received : []);
      } else {
        setSentTransfers([]);
        setReceivedTransfers([]);
      }
    } catch (err) {
      setLoadError(errorMessage(err, 'No pudimos cargar tu cuenta.'));
      setOrders([]);
      setSentTransfers([]);
      setReceivedTransfers([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!getToken()) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const next = encodeURIComponent(`/cuenta${search}`);
      router.replace(`/login?next=${next}`);
      return;
    }
    setUser(getStoredUser());
    const params = new URLSearchParams(window.location.search);
    const code = params.get('transfer');
    if (code) setTransferCode(code);
    // `?transfer=` sin código es el botón «Transferir boleto» de la compra.
    if (code !== null) setTab('transferencias');
    setReady(true);
    void reload();
  }, [router, reload]);

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'COMPLETED'),
    [orders],
  );

  const upcoming = useMemo(() => {
    // La Feria dura 18 días: desde el segundo, sus boletos se iban al Historial, donde no hay QR.
    return completedOrders
      .filter((o) => !eventoTerminado(o.event.startsAt, o.event.endsAt))
      .sort(
        (a, b) =>
          new Date(a.event.startsAt).getTime() - new Date(b.event.startsAt).getTime(),
      );
  }, [completedOrders]);

  const history = useMemo(() => {
    const upcomingIds = new Set(upcoming.map((o) => o.publicId));
    return orders
      .filter((o) => !upcomingIds.has(o.publicId))
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [orders, upcoming]);

  const myTickets = useMemo((): OwnedTicket[] => {
    const list: OwnedTicket[] = [];
    for (const order of completedOrders) {
      if (order.event.transferable === false) continue;
      for (const ticket of orderTickets(order)) {
        if (!ticket.id) continue;
        list.push({
          ...ticket,
          id: ticket.id,
          eventTitle: order.event.title,
          orderPublicId: order.publicId,
        });
      }
    }
    return list;
  }, [completedOrders]);

  // Hay eventos que no dejan transferir: la pestaña sale solo si hay algo que enviar, aceptar o consultar.
  const conTransferencias = tab === 'transferencias' || myTickets.length > 0 || receivedTransfers.length > 0 || sentTransfers.length > 0;

  async function acceptTransfer(code: string) {
    if (acceptBusy) return;
    setAcceptBusy(true);
    try {
      const res = await fetch(`${API_BASE}/tickets/transfer/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ transferCode: code.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        showToast('err', data.message || 'No se pudo aceptar la transferencia');
        return;
      }
      setTransferCode('');
      showToast('ok', 'Transferencia aceptada. El boleto ya está en tu cuenta.');
      await reload();
      setTab('boletos');
    } catch (err) {
      showToast('err', errorMessage(err, 'No se pudo aceptar la transferencia'));
    } finally {
      setAcceptBusy(false);
    }
  }

  async function sendTransfer(e: FormEvent) {
    e.preventDefault();
    if (sendBusy) return;
    setSendBusy(true);
    try {
      const res = await fetch(`${API_BASE}/tickets/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          ticketId: transferForm.ticketId,
          toEmail: transferForm.toEmail.trim(),
          message: transferForm.message.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        showToast('err', data.message || 'No se pudo iniciar la transferencia');
        return;
      }
      setTransferForm({ ticketId: '', toEmail: '', message: '' });
      showToast('ok', 'Transferencia enviada. El destinatario recibirá un código.');
      await reload();
    } catch (err) {
      showToast('err', errorMessage(err, 'No se pudo iniciar la transferencia'));
    } finally {
      setSendBusy(false);
    }
  }

  function logout() {
    clearSession();
    router.push('/');
  }

  const pendingReceived = receivedTransfers.filter((t) => t.status === 'PENDING');

  if (!ready) {
    return (
      <div className={styles.shell} data-fondo-liso="">
        <SiteHeader theme="dark" />
        <main className={styles.page} aria-busy="true">
          <p className={styles.loading}>Verificando sesión…</p>
        </main>
      </div>
    );
  }

  return (
    <div className={styles.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <div
          className={styles.toastRegion}
          aria-live="polite"
          aria-atomic="true"
          role="status"
        >
          {toast ? (
            <p className={toast.type === 'ok' ? styles.toastOk : styles.toastErr}>
              {toast.text}
            </p>
          ) : null}
        </div>

        <header className={styles.hero}>
          <h1>Mi cuenta</h1>
          {user ? (
            <p className={styles.user}>
              {user.firstName ? `Hola, ${user.firstName} · ` : ''}
              <span className={styles.userEmail}>{user.email}</span>
            </p>
          ) : (
            <p className={styles.user}>Tus boletos y tus compras</p>
          )}
        </header>

        <div className={styles.tabBar} role="tablist" aria-label="Secciones de la cuenta">
          {TABS.filter((item) => item.id !== 'transferencias' || conTransferencias).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              className={tab === item.id ? styles.tabActive : styles.tab}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              {item.id === 'boletos' && upcoming.length > 0 ? (
                <span className={styles.tabBadge}>{upcoming.length}</span>
              ) : null}
              {item.id === 'transferencias' && pendingReceived.length > 0 ? (
                <span className={styles.tabBadge}>{pendingReceived.length}</span>
              ) : null}
            </button>
          ))}
        </div>

        {loadError ? (
          <div className={styles.errorBanner} role="alert">
            <p>{loadError}</p>
            <Button type="button" size="md" onClick={() => void reload()}>
              Reintentar
            </Button>
          </div>
        ) : null}

        {tab === 'boletos' ? (
          <section
            id="panel-boletos"
            role="tabpanel"
            aria-labelledby="tab-boletos"
            className={styles.panel}
          >
            <div className={styles.panelHead}>
              <h2>Tus boletos</h2>
              <p className={styles.hint}>
                Abre el QR el día del evento y muéstralo en la entrada.
              </p>
            </div>

            {loading ? (
              <p className={styles.loading} aria-live="polite">
                Cargando tus boletos…
              </p>
            ) : null}

            {received.map((g) => (
              <OrderQrCards
                key={g.event.id}
                publicId={g.passes.publicId}
                received={g.passes}
                event={{
                  title: g.event.title,
                  startsAt: g.event.startsAt,
                  endsAt: g.event.endsAt,
                  venueName: g.event.venue?.name,
                  city: g.event.venue?.city,
                }}
              />
            ))}

            {!loading && !loadError && upcoming.length === 0 && received.length === 0 ? (
              <EmptyState
                title="Sin boletos próximos"
                description="Cuando compres, tus entradas aparecerán aquí listas para el evento."
                action={
                  <Link href="/boletos" className={styles.primaryLink}>
                    Comprar boletos
                  </Link>
                }
              />
            ) : null}

            <ul className={styles.walletList}>
              {upcoming.map((order) => {
                const parts = calendarParts(order.event.startsAt);
                // Tres boletos de General son un solo «General», no tres renglones iguales.
                const places = [...new Set(orderTickets(order).map(seatLabel).filter(Boolean))];
                const count = ticketCount(order);
                const dateAttr = isoDateAttr(order.event.startsAt);
                return (
                  <li key={order.publicId} className={styles.walletCard}>
                    {parts ? (
                      <div className={styles.walletDateBlock} aria-hidden>
                        <strong>{parts.day}</strong>
                        <span>{parts.month}</span>
                      </div>
                    ) : null}
                    <div className={styles.walletBody}>
                      <p className={styles.walletDate}>
                        <time dateTime={dateAttr || undefined}>
                          {rangoDeDias(order.event.startsAt, order.event.endsAt) || (
                            <>
                              {parts?.weekday ? `${parts.weekday} · ` : ''}
                              {timeOfDay(order.event.startsAt) || dateTime(order.event.startsAt)}
                            </>
                          )}
                        </time>
                      </p>
                      <strong className={styles.walletTitle}>{order.event.title}</strong>
                      <p className={styles.walletMeta}>
                        {[
                          order.event.venue?.name,
                          order.event.venue?.city,
                          count ? plural(count, 'boleto').replace(' ', '\u00a0') : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {places.length ? (
                        <p className={styles.walletMeta}>
                          {places.slice(0, 3).join(', ')}
                          {places.length > 3 ? ` y ${places.length - 3} más` : ''}
                        </p>
                      ) : null}
                    </div>
                    <div className={styles.walletActions}>
                      <Link href={`/orders/${order.publicId}`} className={styles.qrCta}>
                        Ver QR
                      </Link>
                      <Link href={`/events/${order.event.slug}`} className={styles.actionLink}>
                        Ver evento
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {tab === 'historial' ? (
          <section
            id="panel-historial"
            role="tabpanel"
            aria-labelledby="tab-historial"
            className={styles.panel}
          >
            <div className={styles.panelHead}>
              <h2>Historial</h2>
              <p className={styles.hint}>Compras de eventos que ya pasaron y las que no se completaron.</p>
            </div>

            {loading ? (
              <p className={styles.loading} aria-live="polite">
                Cargando historial…
              </p>
            ) : null}

            {!loading && history.length === 0 ? (
              <EmptyState
                title="Sin historial"
                description="Aquí verás tus compras de eventos que ya pasaron."
              />
            ) : null}

            <ul className={styles.orderList}>
              {history.map((order) => (
                <li key={order.publicId} className={styles.orderRow}>
                  <div className={styles.orderMain}>
                    <strong>{order.event.title}</strong>
                    <span className={styles.status}>{orderStatusLabel(order.status)}</span>
                    <p className={styles.orderMeta}>
                      {fechaDelEvento(order.event.startsAt, order.event.endsAt, 'corta') || dateTime(order.createdAt)}
                      {order.event.venue?.city ? ` · ${order.event.venue.city}` : ''}
                    </p>
                  </div>
                  <p className={styles.orderTotal}>
                    {money(order.totalAmount, order.currency ?? 'MXN')}
                  </p>
                  <div className={styles.orderLinks}>
                    <Link href={`/orders/${order.publicId}`}>Ver detalle</Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'transferencias' ? (
          <section
            id="panel-transferencias"
            role="tabpanel"
            aria-labelledby="tab-transferencias"
            className={styles.panel}
          >
            <div className={styles.panelHead}>
              <h2>Transferir</h2>
              <p className={styles.hint}>Envía un boleto a otra persona o acepta uno que te mandaron.</p>
            </div>

            {pendingReceived.length > 0 ? (
              <ul className={styles.transferList} aria-label="Boletos que te enviaron">
                {pendingReceived.map((t) => (
                  <li key={t.id} className={styles.incoming}>
                    <div>
                      <strong>Te enviaron un boleto</strong>
                      <span>{t.ticket.event.title}</span>
                    </div>
                    <Button
                      type="button"
                      size="md"
                      disabled={acceptBusy}
                      onClick={() => void acceptTransfer(t.transferCode)}
                    >
                      {acceptBusy ? 'Aceptando…' : 'Aceptar boleto'}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className={styles.transferColumns}>
              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Enviar un boleto</h3>
                {myTickets.length === 0 ? (
                  <p className={styles.hint}>
                    Aquí podrás enviar los boletos que compres.
                  </p>
                ) : (
                  <form onSubmit={sendTransfer} className={styles.formStack}>
                    <div className={styles.field}>
                      <label htmlFor="transfer-ticket">Boleto</label>
                      <select
                        id="transfer-ticket"
                        value={transferForm.ticketId}
                        onChange={(e) =>
                          setTransferForm({ ...transferForm, ticketId: e.target.value })
                        }
                        required
                      >
                        <option value="">Elige un boleto</option>
                        {myTickets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {[t.eventTitle, seatLabel(t), t.code].filter(Boolean).join(' · ')}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      label="Correo de quien lo recibe"
                      type="email"
                      value={transferForm.toEmail}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, toEmail: e.target.value })
                      }
                      required
                      autoComplete="email"
                    />
                    <Input
                      label="Mensaje (opcional)"
                      value={transferForm.message}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, message: e.target.value })
                      }
                    />
                    <Button type="submit" size="md" disabled={sendBusy}>
                      {sendBusy ? 'Enviando…' : 'Enviar boleto'}
                    </Button>
                  </form>
                )}
              </div>

              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Aceptar con código</h3>
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void acceptTransfer(transferCode);
                  }}
                  className={styles.formStack}
                >
                  <Input
                    label="Código que te compartieron"
                    value={transferCode}
                    onChange={(e) => setTransferCode(e.target.value)}
                    required
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <Button type="submit" variant="secondary" size="md" disabled={acceptBusy || !transferCode.trim()}>
                    {acceptBusy ? 'Aceptando…' : 'Aceptar boleto'}
                  </Button>
                </form>
              </div>
            </div>

            {sentTransfers.length > 0 ? (
              <div>
                <h3 className={styles.cardTitle}>Boletos que enviaste</h3>
                <ul className={styles.transferList}>
                  {sentTransfers.map((t) => (
                    <li key={t.id}>
                      <strong>{t.ticket.event.title}</strong>
                      <span>
                        Para {t.toEmail} · {transferStatusLabel(t.status)}
                      </span>
                      <span>Código {t.transferCode}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}

        {tab === 'perfil' ? (
          <section
            id="panel-perfil"
            role="tabpanel"
            aria-labelledby="tab-perfil"
            className={styles.panel}
          >
            <div className={styles.panelHead}>
              <h2>Perfil</h2>
            </div>

            <div className={styles.card}>
              {user ? (
                <dl className={styles.profileGrid}>
                  <div>
                    <dt>Nombre</dt>
                    <dd>
                      {user.firstName} {user.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt>Correo</dt>
                    <dd>{user.email}</dd>
                  </div>
                  {user.role === 'CUSTOMER' ? null : (
                    <div>
                      <dt>Tipo de cuenta</dt>
                      <dd>{accountRoleLabel(user.role)}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className={styles.muted}>Sesión activa sin perfil guardado en este dispositivo.</p>
              )}
              {user && isWorkRole(user.role) ? (
                <p className={styles.workNote}>
                  Aquí están los boletos que compras para ti. Lo de tu puesto se abre en{' '}
                  <a href="https://admin.experiencebt.com.mx">el panel de ExperienceBT</a>.
                </p>
              ) : null}
              <div className={styles.profileActions}>
                <Button type="button" variant="secondary" size="md" onClick={logout}>
                  Cerrar sesión
                </Button>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
