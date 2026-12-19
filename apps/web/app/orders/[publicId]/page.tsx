import type { Metadata } from 'next';
import Link from 'next/link';
import { api, API_PATH } from '@/lib/api';
import {
  longDateTime,
  moneyExact,
  orderStatusLabel,
  paymentMethodLabel,
} from '@/lib/format';
import { SITE_NAME } from '@/lib/seo';
import type { OrderDetail, OrderTicket } from '@/lib/storefront-types';
import { SiteHeader } from '@/components/SiteHeader';
import { OrderQrCards } from '@/components/OrderQrCards';
import { PaymentReturnWatcher } from '@/components/PaymentReturnWatcher';
import { SimulateDemoPaymentButton } from '@/components/SimulateDemoPaymentButton';
import { OrderTokenRecovery } from '@/components/OrderTokenRecovery';
import { isOrderToken, withOrderToken } from '@/lib/order-access';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { PurchaseSteps } from '@/components/storefront/PurchaseSteps';
import { TICKETS_HREF } from '@/lib/purchase-routes';
import {
  TrustRow,
  TRUST_OFFICIAL,
  TRUST_QR,
  trustPayment,
  trustTransfer,
} from '@/components/storefront/TrustRow';
import styles from './order.module.scss';

function seatLabel(ticket: OrderTicket): string | null {
  const parts = [
    ticket.section,
    ticket.row ? `Fila ${ticket.row}` : null,
    ticket.seatNumber ? `Asiento ${ticket.seatNumber}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

function googleCalendarUrl(order: OrderDetail): string | null {
  const ev = order.event;
  if (!ev?.startsAt) return null;
  const start = new Date(ev.startsAt);
  const end = ev.endsAt ? new Date(ev.endsAt) : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: `Orden ${order.publicId} · Boletos ${SITE_NAME}`,
    location: [ev.venue?.name, ev.venue?.address, ev.venue?.city].filter(Boolean).join(', '),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function isFailedStatus(status: string): boolean {
  return (
    status === 'FAILED' ||
    status === 'EXPIRED' ||
    status === 'CANCELLED' ||
    status === 'CANCELED' ||
    status === 'REFUNDED'
  );
}

function nextStepCopy(order: OrderDetail, completed: boolean, isDemoFlow: boolean): string {
  if (completed) {
    return 'Guarda tus QR o el PDF. Preséntalos en el acceso el día del evento.';
  }
  if (isFailedStatus(order.status) && order.posOps?.paidUnfulfilled) {
    return 'No tienes que hacer nada: te reembolsamos al mismo medio de pago. Si quieres ir, elige boletos de nuevo.';
  }
  if (isFailedStatus(order.status)) {
    return 'Esta orden ya no se puede pagar. Elige boletos de nuevo.';
  }
  if (order.paymentMethod === 'SPEI') {
    return isDemoFlow
      ? 'Modo demo: simula el acreditamiento del pago para liberar tus boletos.'
      : 'Transfiere el monto exacto con la referencia indicada. Actualizamos el estado al acreditar.';
  }
  if (order.paymentMethod === 'OXXO') {
    return isDemoFlow
      ? 'Modo demo: simula el pago OXXO para liberar tus boletos.'
      : 'Paga en OXXO con la referencia exacta. Te avisamos cuando se confirme.';
  }
  return isDemoFlow
    ? 'Si el pago demo no se confirmó, reintenta desde la pantalla de pago.'
    : 'Si no completaste el pago, reinténtalo. No se cobra dos veces por la misma orden.';
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  return {
    title: `Orden ${publicId}`,
    description: `Detalle privado de tu orden ${publicId} en ${SITE_NAME}.`,
    robots: { index: false, follow: false },
  };
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { publicId } = await params;
  // Comprador invitado: la API pide la llave de la orden (?token=, del pago o del correo) o una sesión.
  const rawToken = (await searchParams).token;
  const orderToken = isOrderToken(rawToken) ? rawToken : null;
  let order: OrderDetail | null = null;
  let gatewayDemo = false;
  try {
    order = await api<OrderDetail>(withOrderToken(`/orders/${publicId}`, orderToken));
  } catch {
    order = null;
  }
  try {
    const cfg = await api<{ demo?: boolean }>('/payments/config');
    gatewayDemo = Boolean(cfg?.demo);
  } catch {
    gatewayDemo = false;
  }

  if (!order) {
    return (
      <div className={styles.shell}>
        <SiteHeader theme="dark" />
        <main className={styles.page}>
          <OrderTokenRecovery publicId={publicId} />
          <PurchaseSteps current="done" />
          <div className={styles.empty}>
            <h1>Orden no encontrada</h1>
            <p>
              Revisa el enlace, espera unos segundos si acabas de pagar, o inicia sesión para ver
              tus boletos.
            </p>
            <div className={styles.actions}>
              <Link href="/cuenta" className={styles.link}>
                Ir a mi cuenta
              </Link>
              <Link href="/ayuda" className={styles.ghost}>
                Centro de ayuda
              </Link>
              <Link href="/boletos" className={styles.secondary}>
                Ver eventos
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const tickets = order.items.flatMap((item) => item.tickets);
  const cal = googleCalendarUrl(order);
  const pendingMeta = order.pendingPayment?.metadata;
  const completed = order.status === 'COMPLETED';
  const pending = order.status === 'PENDING';
  const failed = isFailedStatus(order.status);
  // Pagó, pero el lugar ya no existía (apartado vencido o agotado): no es «falló», es «te devolvemos tu dinero».
  const paidNoSeat = failed && Boolean(order.posOps?.paidUnfulfilled);
  const isDemoFlow = gatewayDemo || pendingMeta?.demo === true;
  const recoverEventHref = TICKETS_HREF;
  // Pasarelas con liga de pago (Mercado Pago, CentumPay): retomar el pago es
  // volver a su liga; Banorte: la página /pago.
  const isMercadoPago =
    pendingMeta?.type === 'MERCADOPAGO' || pendingMeta?.type === 'CENTUMPAY';
  const paymentHref = isMercadoPago && pendingMeta?.redirectUrl
    ? pendingMeta.redirectUrl
    : `/orders/${publicId}/pago${order.paymentMethod ? `?method=${order.paymentMethod}` : ''}`;
  const pdfHref = `${API_PATH}${withOrderToken(`/orders/${publicId}/tickets.pdf`, orderToken)}`;
  const speiReference =
    pendingMeta?.concept || pendingMeta?.reference || order.pendingPayment?.reference || publicId;
  const oxxoReference =
    pendingMeta?.reference || order.pendingPayment?.reference || publicId;

  const timeline = [
    { id: 'order', label: 'Orden creada', done: true, current: false },
    {
      id: 'pay',
      label: completed
        ? 'Pago confirmado'
        : pending
          ? 'Esperando pago'
          : paidNoSeat
            ? 'Pago recibido, se reembolsa'
            : orderStatusLabel(order.status),
      done: completed,
      current: pending,
    },
    {
      id: 'tickets',
      label: completed ? 'Boletos listos' : paidNoSeat ? 'Sin lugares disponibles' : 'Entrega de QR',
      done: completed && tickets.length > 0,
      current: completed && tickets.length === 0,
    },
  ];

  const trustItems = [
    TRUST_OFFICIAL,
    TRUST_QR,
    trustPayment(isDemoFlow),
    trustTransfer(true),
  ];

  return (
    <div className={styles.shell}>
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <PurchaseSteps current={completed ? 'done' : 'pay'} />

        <Breadcrumbs
          trail={[
            { name: 'Inicio', path: '/' },
            { name: 'Mi cuenta', path: '/cuenta' },
            // Folio corto: el completo no cabía en el teléfono y se cortaba con «…» (está completo abajo).
            { name: `Orden ${order.publicId.slice(0, 8)}` },
          ]}
        />

        <header className={styles.hero}>
          {completed ? (
            <p className={styles.ok}>Compra confirmada</p>
          ) : pending ? (
            <p className={styles.pending}>
              Pago pendiente
              {order.paymentMethod ? ` · ${paymentMethodLabel(order.paymentMethod)}` : ''}
            </p>
          ) : paidNoSeat ? (
            <p className={styles.pending}>Pago recibido · sin lugares</p>
          ) : (
            <p className={styles.failed}>{orderStatusLabel(order.status)}</p>
          )}
          <h1>
            {completed
              ? 'Tus boletos están listos'
              : pending
                ? 'Completa tu pago'
                : paidNoSeat
                  ? 'Te devolvemos tu dinero'
                  : 'Revisa el estado de tu orden'}
          </h1>
          <p className={styles.sub}>
            Orden <code>{completed ? order.publicId.slice(0, 8).toUpperCase() : order.publicId}</code>
            {order.buyerEmail ? ` · ${order.buyerEmail}` : ''}
          </p>
        </header>

        {/* Compra confirmada: lo primero son los pases; luego qué hacer con ellos. */}
        {completed && (
          <>
            <OrderQrCards
              publicId={order.publicId}
              event={
                order.event
                  ? {
                      title: order.event.title,
                      startsAt: order.event.startsAt,
                      venueName: order.event.venue?.name ?? null,
                      city: order.event.venue?.city ?? null,
                    }
                  : undefined
              }
            />
            <div className={`${styles.actions} ${styles.passActions}`}>
              <a className={styles.link} href={pdfHref} download>
                Descargar PDF
              </a>
              {cal && (
                <a className={styles.secondary} href={cal} target="_blank" rel="noreferrer">
                  Agregar al calendario
                </a>
              )}
              <Link href="/cuenta?transfer=" className={styles.ghost}>
                Transferir boleto
              </Link>
            </div>
          </>
        )}

        {!completed && (
        <section className={styles.timeline} aria-label="Estado de la compra">
          <ol>
            {timeline.map((step) => (
              <li
                key={step.id}
                className={
                  step.done ? styles.tlDone : step.current ? styles.tlCurrent : styles.tlTodo
                }
              >
                <span>{step.label}</span>
              </li>
            ))}
          </ol>
          <p className={styles.nextStep} role="status">
            <strong>Siguiente paso:</strong> {nextStepCopy(order, completed, isDemoFlow)}
          </p>
        </section>
        )}

        <PaymentReturnWatcher
          publicId={publicId}
          initialStatus={order.status}
          resumeUrl={isMercadoPago ? pendingMeta?.redirectUrl ?? null : null}
        />

        {order.event && (
          <section className={styles.eventCard} aria-label="Evento">
            <div>
              <p className={styles.kicker}>Evento</p>
              <h2>{order.event.title}</h2>
              <p>{longDateTime(order.event.startsAt)}</p>
              {order.event.venue && (
                <p>
                  {order.event.venue.name}
                  {order.event.venue.city ? ` · ${order.event.venue.city}` : ''}
                </p>
              )}
            </div>
            <div className={styles.eventSide}>
              <strong>
                {moneyExact(order.totalAmount, order.currency)}
              </strong>
              {order.paymentMethod && (
                <span className={styles.methodChip}>
                  {paymentMethodLabel(order.paymentMethod)}
                </span>
              )}
              {order.event.slug && (
                <Link href={`/events/${order.event.slug}`} className={styles.textLink}>
                  Ver evento
                </Link>
              )}
            </div>
          </section>
        )}

        {pending && (order.paymentMethod === 'SPEI' || order.paymentMethod === 'OXXO') && (
          <section className={styles.section}>
            <h2>Instrucciones de pago</h2>
            {order.paymentMethod === 'SPEI' && (
              <div className={styles.instructions}>
                <p>
                  {isDemoFlow
                    ? 'Datos SPEI de prueba (no uses en banca real):'
                    : 'Transfiere por SPEI a la siguiente cuenta:'}
                </p>
                {pendingMeta?.clabe && (
                  <p>
                    <strong>CLABE:</strong> <code>{pendingMeta.clabe}</code>
                  </p>
                )}
                <p>
                  <strong>Referencia / concepto:</strong> <code>{speiReference}</code>
                </p>
                <p>
                  Monto exacto:{' '}
                  <strong>{moneyExact(order.totalAmount, order.currency)}</strong>
                </p>
              </div>
            )}
            {order.paymentMethod === 'OXXO' && (
              <div className={styles.instructions}>
                <p>
                  {isDemoFlow
                    ? 'Referencia OXXO de prueba:'
                    : 'Paga en cualquier OXXO con esta referencia:'}
                </p>
                <p>
                  <code>{oxxoReference}</code>
                </p>
                <p>
                  Monto exacto:{' '}
                  <strong>{moneyExact(order.totalAmount, order.currency)}</strong>
                </p>
              </div>
            )}
            {isDemoFlow && (
              <SimulateDemoPaymentButton orderId={order.id} publicId={order.publicId} />
            )}
            <Link href={paymentHref} className={styles.textLink}>
              Ver instrucciones completas →
            </Link>
          </section>
        )}

        {pending && order.paymentMethod === 'CARD' && (
          <section className={styles.section}>
            <h2>Recuperar pago con tarjeta</h2>
            <p className={styles.mutedBlock}>
              {isDemoFlow
                ? 'El pago demo no terminó de confirmarse. Puedes reintentar sin crear una orden nueva.'
                : 'Si cerraste la ventana de pago o hubo un error de red, reintenta. La orden ya existe y no se cobra dos veces.'}
            </p>
            <Link href={paymentHref} className={styles.link}>
              Continuar pago
            </Link>
          </section>
        )}

        {pending && !order.paymentMethod && (
          <section className={styles.section}>
            <h2>Pago pendiente</h2>
            <p className={styles.mutedBlock}>
              Tu orden está a la espera de confirmación. Abre las instrucciones de pago para
              continuar.
            </p>
            <Link href={paymentHref} className={styles.link}>
              Ir a pago
            </Link>
          </section>
        )}

        {failed && (
          <section className={styles.section} aria-live="polite">
            <h2>{paidNoSeat ? 'Tu pago llegó cuando ya no había lugar' : 'No se pudo completar'}</h2>
            <p className={styles.mutedBlock}>
              {paidNoSeat
                ? `Recibimos ${moneyExact(order.totalAmount, order.currency)}, pero tu apartado ya había vencido y esos boletos se vendieron. No pierdes tu dinero: lo reembolsamos al mismo medio de pago. Si tienes dudas, escríbenos desde Ayuda con tu orden ${order.publicId.slice(0, 8).toUpperCase()}.`
                : `Estado: ${orderStatusLabel(order.status)}. No hay cargo activo. Elige boletos de nuevo para generar una nueva reserva.`}
            </p>
            <div className={styles.actions}>
              <Link href={recoverEventHref} className={styles.link}>
                Elegir boletos de nuevo
              </Link>
              <Link href="/cart" className={styles.ghost}>
                Ir al carrito
              </Link>
              <Link href="/ayuda" className={styles.ghost}>
                Ayuda
              </Link>
            </div>
          </section>
        )}

        {!completed && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2>Tus boletos ({tickets.length})</h2>
            {completed && (
              <a className={styles.pdfLink} href={pdfHref} download>
                Descargar PDF
              </a>
            )}
          </div>
          <ul className={styles.ticketList}>
            {tickets.map((ticket) => (
              <li key={ticket.id ?? ticket.code}>
                <code>{ticket.code}</code>
                <span>{seatLabel(ticket) || 'Entrada general'}</span>
              </li>
            ))}
            {!tickets.length && (
              <li className={styles.muted}>
                {pending
                  ? 'Los códigos QR aparecerán cuando el pago se confirme.'
                  : 'Aún no hay boletos asociados a esta orden.'}
              </li>
            )}
          </ul>
        </section>
        )}

        {completed && (
          <section className={styles.help} aria-label="Ayuda post-compra">
            <h2>¿Necesitas ayuda?</h2>
            <ul>
              <li>
                <strong>Reenviar boletos:</strong> descarga el PDF de esta página o revisa el
                correo de confirmación. Si no llegó, consulta{' '}
                <Link href="/ayuda">ayuda</Link>.
              </li>
              <li>
                <strong>Transferir boletos:</strong> cede un boleto desde{' '}
                <Link href="/cuenta?transfer=">Mi cuenta</Link>.
              </li>
              <li>
                <strong>Soporte:</strong> dudas de acceso, pago o entrega en{' '}
                <Link href="/ayuda">/ayuda</Link>.
              </li>
            </ul>
          </section>
        )}

        <div className={styles.actions}>
          {pending && (
            <Link href={paymentHref} className={styles.link}>
              Ir a instrucciones de pago
            </Link>
          )}
          <Link href="/cuenta" className={styles.ghost}>
            Ir a Mis boletos
          </Link>
          <Link href="/boletos" className={styles.ghost}>
            Ver más eventos
          </Link>
        </div>

        <div className={styles.trustWrap}>
          <TrustRow items={trustItems} label="Garantías de tu compra" />
        </div>
      </main>
    </div>
  );
}
