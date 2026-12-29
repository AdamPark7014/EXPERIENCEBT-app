'use client';

import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { accountRoleLabel, isWorkRole } from '@boletera/shared';
import { Button, EmptyState, Input } from '@boletera/ui';
import { PerfilAcceso } from '@/components/cuenta/PerfilAcceso';
import { OrderQrCards } from '@/components/OrderQrCards';
import { SiteHeader } from '@/components/SiteHeader';
import { ApiError, errorMessage } from '@/lib/api';
import { clearSession, getStoredUser, getToken, type AuthUser } from '@/lib/auth';
import { apiCuenta, cierraSesion } from '@/lib/sesion';
import {
  boletosPorEnviar,
  conBoletos,
  enlaceDeOrden,
  esDeOtraTienda,
  estadoDelEnvio,
  guardarCuenta,
  leerCuenta,
  lugarDelBoleto,
} from '@/lib/cuenta';
import { guardarCuentaSinSenal } from '@/lib/pase-sin-senal';
import { groupReceived, type ReceivedGroup, type ReceivedPasses } from '@/lib/dynamic-qr';
import {
  calendarParts,
  dateTime,
  eventoTerminado,
  fechaDelEvento,
  isoDateAttr,
  moneyAuto,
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

/** Compras que no terminaron en boleto: se ofrece volver a comprar. */
const SIN_COMPLETAR = new Set(['CANCELLED', 'EXPIRED', 'FAILED']);

function transferStatusLabel(status: string): string {
  return TRANSFER_STATUS_LABEL[status] ?? status;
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

/** La silueta de dos boletos mientras llegan: la página ya tiene su forma y no brinca. */
function Huecos({ texto }: { texto: string }) {
  return (
    <div className={styles.huecos} role="status">
      <span className={styles.soloLector}>{texto}</span>
      <i aria-hidden />
      <i aria-hidden />
    </div>
  );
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
  const [cargada, setCargada] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('boletos');
  const [transferCode, setTransferCode] = useState('');
  // Viene del correo «Te mandaron un boleto»: se acepta con un toque, sin copiar códigos.
  const [codigoDelEnlace, setCodigoDelEnlace] = useState('');
  const [otroCorreo, setOtroCorreo] = useState(false);
  const [transferForm, setTransferForm] = useState({ ticketId: '', toEmail: '', message: '' });
  const [sendBusy, setSendBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [host, setHost] = useState('');
  const relojDelAviso = useRef(0);
  const barra = useRef<HTMLDivElement>(null);

  /** La sesión terminó de verdad: se entra de nuevo y se regresa a lo mismo, con el boleto que venía en el enlace. */
  const aEntrar = useCallback(() => {
    clearSession();
    router.replace(`/login?next=${encodeURIComponent(`/cuenta${window.location.search}`)}`);
  }, [router]);

  const showToast = useCallback((type: Toast['type'], text: string) => {
    window.clearTimeout(relojDelAviso.current);
    setToast({ type, text });
    // Un error se lee con calma: dice qué corregir.
    relojDelAviso.current = window.setTimeout(() => setToast(null), type === 'ok' ? 5000 : 10_000);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // Cada parte se pinta al llegar: los boletos propios no esperan a los envíos.
      const compras = apiCuenta<OrderListItem[]>('/orders/mine').then((lista) => {
        const mias = Array.isArray(lista) ? lista : [];
        setOrders(mias);
        setCargada(true);
        guardarCuenta(getStoredUser()?.id, mias);
        if (mias.some((o) => conBoletos(o.status))) void guardarCuentaSinSenal();
      });
      const envios = apiCuenta<TicketTransferInbox>('/tickets/transfer/mine').then((inbox) => {
        setSentTransfers(Array.isArray(inbox.sent) ? inbox.sent : []);
        setReceivedTransfers(Array.isArray(inbox.received) ? inbox.received : []);
      });
      const recibidos = apiCuenta<ReceivedPasses>('/tickets/transfer/received-passes').then((d) => setReceived(groupReceived(d)));
      const [c, ...resto] = await Promise.allSettled([compras, envios, recibidos]);
      if (c.status === 'rejected') throw c.reason;
      // Lo que ya se veía de envíos y recibidos se queda; solo se avisa que falta algo.
      if (resto.some((r) => r.status === 'rejected')) setLoadError('No pudimos cargar los boletos que te mandaron. Tus compras sí están al día.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return aEntrar();
      // Lo que ya estaba en pantalla se queda: sin señal, los boletos son justo lo que hace falta.
      setLoadError(
        leerCuenta(getStoredUser()?.id)
          ? 'No pudimos actualizar tu cuenta. Ves lo último que guardó este teléfono.'
          : errorMessage(err, 'No pudimos cargar tu cuenta.'),
      );
    } finally {
      setLoading(false);
    }
  }, [aEntrar]);

  useEffect(() => {
    if (!getToken()) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const next = encodeURIComponent(`/cuenta${search}`);
      router.replace(`/login?next=${next}`);
      return;
    }
    const cuenta = getStoredUser();
    setUser(cuenta);
    setHost(window.location.host);
    const copia = leerCuenta(cuenta?.id);
    if (copia) {
      setOrders(copia);
      setCargada(true);
    }
    const params = new URLSearchParams(window.location.search);
    const code = params.get('transfer');
    if (code?.trim()) setCodigoDelEnlace(code.trim());
    // `?transfer=` sin código es el botón «Transferir boleto» de la compra.
    if (code !== null) setTab('transferencias');
    setReady(true);
    void reload();
  }, [router, reload]);

  const completedOrders = useMemo(
    () => orders.filter((o) => conBoletos(o.status)),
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

  const myTickets = useMemo(() => boletosPorEnviar(upcoming, sentTransfers), [upcoming, sentTransfers]);

  // Hay eventos que no dejan transferir: la pestaña sale solo si hay algo que enviar, aceptar o consultar.
  const conTransferencias = tab === 'transferencias' || myTickets.length > 0 || receivedTransfers.length > 0 || sentTransfers.length > 0;

  async function acceptTransfer(code: string) {
    if (acceptBusy) return;
    setAcceptBusy(true);
    setOtroCorreo(false);
    try {
      await apiCuenta('/tickets/transfer/accept', {
        method: 'POST',
        body: JSON.stringify({ transferCode: code.trim() }),
      });
      setTransferCode('');
      setCodigoDelEnlace('');
      // Al recargar no se vuelve a ofrecer.
      window.history.replaceState(null, '', '/cuenta');
      showToast('ok', 'Listo. El boleto ya está en tu cuenta.');
      await reload();
      setTab('boletos');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return aEntrar();
      if (err instanceof ApiError && err.status === 403 && code.trim() === codigoDelEnlace) setOtroCorreo(true);
      else showToast('err', errorMessage(err, 'No pudimos aceptar el boleto. Inténtalo de nuevo.'));
    } finally {
      setAcceptBusy(false);
    }
  }

  async function sendTransfer(e: FormEvent) {
    e.preventDefault();
    if (sendBusy) return;
    setSendBusy(true);
    try {
      await apiCuenta('/tickets/transfer', {
        method: 'POST',
        body: JSON.stringify({
          ticketId: transferForm.ticketId,
          toEmail: transferForm.toEmail.trim(),
          message: transferForm.message.trim() || undefined,
        }),
      });
      showToast('ok', `Le mandamos el boleto a ${transferForm.toEmail.trim()}. Mientras no lo acepte, puedes cancelarlo.`);
      setTransferForm({ ticketId: '', toEmail: '', message: '' });
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return aEntrar();
      showToast('err', errorMessage(err, 'No pudimos enviar el boleto. Inténtalo de nuevo.'));
      // Sin respuesta, el envío pudo quedar hecho: se consulta para no mandarlo dos veces.
      if (err instanceof ApiError && err.status === 0) await reload();
    } finally {
      setSendBusy(false);
    }
  }

  async function cancelTransfer(id: string) {
    if (cancelBusy) return;
    setCancelBusy(id);
    try {
      await apiCuenta(`/tickets/transfer/${id}/cancel`, { method: 'POST' });
      showToast('ok', 'Envío cancelado. El boleto sigue siendo tuyo.');
      await reload();
    } catch (err) {
      showToast('err', errorMessage(err, 'No pudimos cancelar el envío. Inténtalo de nuevo.'));
    } finally {
      setCancelBusy(null);
    }
  }

  // Con teclado, las flechas cambian de pestaña (la que no está elegida no recibe el tabulador).
  function moverPestana(e: KeyboardEvent<HTMLDivElement>) {
    const ids = pestanas.map((p) => p.id);
    const i = ids.indexOf(tab);
    let destino: TabId;
    if (e.key === 'ArrowRight') destino = ids[(i + 1) % ids.length];
    else if (e.key === 'ArrowLeft') destino = ids[(i - 1 + ids.length) % ids.length];
    else if (e.key === 'Home') destino = ids[0];
    else if (e.key === 'End') destino = ids[ids.length - 1];
    else return;
    e.preventDefault();
    setTab(destino);
    barra.current?.querySelector<HTMLButtonElement>(`#tab-${destino}`)?.focus();
  }

  function logout() {
    cierraSesion();
    router.push('/');
  }

  function entrarConOtroCorreo() {
    cierraSesion();
    router.push(`/login?next=${encodeURIComponent(`/cuenta?transfer=${codigoDelEnlace}`)}`);
  }

  const pendingReceived = receivedTransfers.filter((t) => estadoDelEnvio(t) === 'PENDING' && t.transferCode !== codigoDelEnlace);
  const pestanas = TABS.filter((item) => item.id !== 'transferencias' || conTransferencias);
  const esperando = loading && !cargada;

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
              {user.firstName ? <span className={styles.saludo}>Hola, {user.firstName}</span> : null}
              <span className={styles.userEmail}>{user.email}</span>
            </p>
          ) : (
            <p className={styles.user}>Tus boletos y tus compras</p>
          )}
        </header>

        <div className={styles.tabBar} role="tablist" aria-label="Secciones de la cuenta" ref={barra} onKeyDown={moverPestana}>
          {pestanas.map((item) => (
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
          <div className={cargada ? styles.avisoCopia : styles.errorBanner} role="alert">
            <p>{loadError}</p>
            <Button type="button" size="md" loading={loading} onClick={() => void reload()}>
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

            {esperando ? <Huecos texto="Cargando tus boletos…" /> : null}

            {received.filter((g) => g.event.status === 'CANCELLED').map((g) => (
              <p key={g.event.id} className={styles.cancelado}>
                <strong>{g.event.title} se canceló.</strong> Te pasaron ese boleto: el dinero se le devuelve a quien lo compró.
              </p>
            ))}
            {received.filter((g) => g.event.status !== 'CANCELLED').map((g) => (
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

            {cargada && !loading && !loadError && upcoming.length === 0 && received.length === 0 ? (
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
                const places = [...new Set(orderTickets(order).map(lugarDelBoleto).filter(Boolean))];
                const count = ticketCount(order);
                const dateAttr = isoDateAttr(order.event.startsAt);
                const cancelado = order.event.status === 'CANCELLED';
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
                      {cancelado ? <p className={styles.avisoEvento}>Se canceló</p> : null}
                      {order.event.status === 'RESCHEDULED' ? <p className={styles.avisoEvento}>Cambió de fecha</p> : null}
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
                      <Link href={enlaceDeOrden(order, host)} className={styles.qrCta}>
                        {cancelado ? 'Ver mi reembolso' : 'Ver QR'}
                      </Link>
                      {cancelado ? null : <Link
                        href={`${esDeOtraTienda(order, host) ? `https://${order.host}` : ''}/events/${order.event.slug}`}
                        className={styles.actionLink}
                      >
                        Ver evento
                      </Link>}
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

            {esperando ? <Huecos texto="Cargando tu historial…" /> : null}

            {cargada && history.length === 0 ? (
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
                    {moneyAuto(order.totalAmount, order.currency ?? 'MXN')}
                  </p>
                  <div className={styles.orderLinks}>
                    <Link href={enlaceDeOrden(order, host)}>Ver detalle</Link>
                    {SIN_COMPLETAR.has(order.status) &&
                    !esDeOtraTienda(order, host) &&
                    !eventoTerminado(order.event.startsAt, order.event.endsAt) ? (
                      <Link href="/boletos">Volver a comprar</Link>
                    ) : null}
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

            {codigoDelEnlace ? (
              <div className={styles.regalo}>
                <h3 className={styles.cardTitle}>Te mandaron un boleto</h3>
                {otroCorreo ? (
                  <>
                    <p role="alert">
                      Se mandó a otro correo, no a <strong>{user?.email}</strong>. Entra con el correo donde te llegó el aviso.
                    </p>
                    <Button type="button" size="md" onClick={entrarConOtroCorreo}>
                      Entrar con otro correo
                    </Button>
                  </>
                ) : (
                  <>
                    <p>
                      {receivedTransfers.find((t) => t.transferCode === codigoDelEnlace)?.ticket.event.title ?? 'Acéptalo para que quede a tu nombre.'}
                    </p>
                    <Button type="button" size="md" disabled={acceptBusy} onClick={() => void acceptTransfer(codigoDelEnlace)}>
                      {acceptBusy ? 'Aceptando…' : 'Aceptar boleto'}
                    </Button>
                  </>
                )}
              </div>
            ) : null}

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
                    {upcoming.length ? 'No tienes más boletos por enviar.' : 'Aquí podrás enviar los boletos que compres.'}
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
                            {t.etiqueta}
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
                  {sentTransfers.map((t) => {
                    const estado = estadoDelEnvio(t);
                    return (
                      <li key={t.id} className={styles.incoming}>
                        <div>
                          <strong>{[t.ticket.event.title, lugarDelBoleto(t.ticket)].filter(Boolean).join(' · ')}</strong>
                          <span>
                            Para {t.toEmail} · {transferStatusLabel(estado)}
                          </span>
                          {estado === 'PENDING' ? <span>Código {t.transferCode}</span> : null}
                        </div>
                        {estado === 'PENDING' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            disabled={cancelBusy !== null}
                            onClick={() => void cancelTransfer(t.id)}
                          >
                            {cancelBusy === t.id ? 'Cancelando…' : 'Cancelar envío'}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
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
              ) : !ready ? null : (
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
              <PerfilAcceso
                avisar={(texto) => showToast('ok', texto)}
                alEliminar={() => {
                  clearSession();
                  router.replace('/');
                }}
              />
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
