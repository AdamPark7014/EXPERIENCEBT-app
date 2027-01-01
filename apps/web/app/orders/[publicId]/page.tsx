import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { eventDays } from "@boletera/shared";
import { ApiError, api } from "@/lib/api";
import { OrdenSinServidor } from "@/components/OrdenSinServidor";
import {
  eventoTerminado,
  fechaDelEvento,
  rangoDeDias,
  moneyExact,
  orderStatusLabel,
  paymentMethodLabel,
} from "@/lib/format";
import { resolveSiteNameForTenant } from "@/lib/tenant-page";
import type { OrderDetail } from "@/lib/storefront-types";
import { SiteHeader } from "@/components/SiteHeader";
import { OrderQrCards } from "@/components/OrderQrCards";
import { PaymentReturnWatcher } from "@/components/PaymentReturnWatcher";
import { SimulateDemoPaymentButton } from "@/components/SimulateDemoPaymentButton";
import { OrderTokenRecovery } from "@/components/OrderTokenRecovery";
import { seTransfiere } from "@/lib/sales";
import { isOrderToken, withOrderToken } from "@/lib/order-access";
import { PurchaseSteps } from "@/components/storefront/PurchaseSteps";
import { eventTicketsHref } from "@/lib/purchase-routes";
import { conBoletos } from "@/lib/cuenta";
import styles from "./order.module.scss";

/** `2027-05-09` → `20270510`: en un evento de día completo, Google excluye el último día. */
function diaSiguiente(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function googleCalendarUrl(
  order: OrderDetail,
  siteName: string,
): string | null {
  const ev = order.event;
  if (!ev?.startsAt) return null;
  const start = new Date(ev.startsAt);
  const end = ev.endsAt
    ? new Date(ev.endsAt)
    : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  // Un evento de varios días va como días completos: antes apartaba del primer día al último sin parar.
  const dias = rangoDeDias(ev.startsAt, ev.endsAt)
    ? eventDays(ev.startsAt, ev.endsAt ?? null)
    : [];
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: dias.length
      ? `${dias[0].replace(/-/g, "")}/${diaSiguiente(dias[dias.length - 1])}`
      : `${fmt(start)}/${fmt(end)}`,
    details: `Orden ${order.publicId} · Boletos ${siteName}`,
    location: [ev.venue?.name, ev.venue?.address, ev.venue?.city]
      .filter(Boolean)
      .join(", "),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function isFailedStatus(status: string): boolean {
  return (
    status === "FAILED" ||
    status === "EXPIRED" ||
    status === "CANCELLED" ||
    status === "CANCELED" ||
    status === "REFUNDED"
  );
}

function nextStepCopy(
  order: OrderDetail,
  completed: boolean,
  isDemoFlow: boolean,
): string {
  if (completed) {
    return "Abre tus pases antes de llegar y muéstralos en el acceso: el QR cambia cada pocos segundos.";
  }
  if (isFailedStatus(order.status) && order.posOps?.paidUnfulfilled) {
    return "No tienes que hacer nada: te reembolsamos al mismo medio de pago. Si quieres ir, elige boletos de nuevo.";
  }
  if (isFailedStatus(order.status)) {
    return "Esta orden ya no se puede pagar. Elige boletos de nuevo.";
  }
  if (order.paymentMethod === "SPEI") {
    return isDemoFlow
      ? "Compra de prueba: usa el botón de abajo para simular el pago."
      : "Transfiere el monto exacto con la referencia de abajo. En cuanto llegue, tus boletos aparecen aquí.";
  }
  if (order.paymentMethod === "OXXO") {
    return isDemoFlow
      ? "Compra de prueba: usa el botón de abajo para simular el pago."
      : "Paga en OXXO con la referencia exacta. Te avisamos cuando se confirme.";
  }
  return isDemoFlow
    ? "Compra de prueba: continúa el pago para ver tus boletos."
    : "Si no completaste el pago, reinténtalo. No se cobra dos veces por la misma orden.";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  const siteName = await resolveSiteNameForTenant(
    (await headers()).get("x-ebt-tenant"),
  );
  return {
    title: `Orden ${publicId.slice(0, 8).toUpperCase()}`,
    description: `Tu orden en ${siteName}.`,
    robots: { index: false, follow: false },
  };
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{ token?: string | string[]; pago?: string | string[] }>;
}) {
  const { publicId } = await params;
  // Comprador invitado: la API pide la llave de la orden (?token=, del pago o del correo) o una sesión.
  const { token: rawToken, pago } = await searchParams;
  const orderToken = isOrderToken(rawToken) ? rawToken : null;
  let order: OrderDetail | null = null;
  let gatewayDemo = false;
  let fallaNuestra = false;
  try {
    order = await api<OrderDetail>(
      withOrderToken(`/orders/${publicId}`, orderToken),
    );
  } catch (cause) {
    order = null;
    // 4xx: la orden no existe o falta la llave. Lo demás es falla nuestra: a quien ya pagó no se le dice «no existe».
    fallaNuestra = !(cause instanceof ApiError) || cause.isRetryable;
  }
  try {
    const cfg = await api<{ demo?: boolean }>("/payments/config");
    gatewayDemo = Boolean(cfg?.demo);
  } catch {
    gatewayDemo = false;
  }

  if (!order && fallaNuestra) {
    return (
      <div className={styles.shell} data-fondo-liso="">
        <SiteHeader theme="dark" />
        <main className={styles.page}>
          <OrdenSinServidor publicId={publicId} />
        </main>
      </div>
    );
  }

  if (!order) {
    return (
      <div className={styles.shell} data-fondo-liso="">
        <SiteHeader theme="dark" />
        <main className={styles.page}>
          <OrderTokenRecovery publicId={publicId} />
          <PurchaseSteps current="done" />
          <div className={styles.empty}>
            <h1>Orden no encontrada</h1>
            <p>
              Si acabas de pagar, espera unos segundos y vuelve a abrir el
              enlace. Si no, te lo reenviamos a tu correo.
            </p>
            <div className={styles.actions}>
              <Link href="/recuperar" className={styles.link}>
                Recuperar mis boletos
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const tickets = order.items.flatMap((item) => item.tickets);
  // El nombre sale del cliente que vende, no del que se usó al compilar.
  const cal = googleCalendarUrl(
    order,
    await resolveSiteNameForTenant((await headers()).get("x-ebt-tenant")),
  );
  const pendingMeta = order.pendingPayment?.metadata;
  // El evento se canceló y esta compra aún no se devuelve: no hay pase que enseñar, hay dinero que regresar.
  const eventoCancelado =
    order.event?.status === "CANCELLED" && conBoletos(order.status);
  const completed = conBoletos(order.status) && !eventoCancelado;
  const reembolsada = order.status === "REFUNDED";
  const devuelto = Number(order.refundedAmount ?? 0);
  const porDevolver = Math.max(0, Number(order.totalAmount) - devuelto);
  const terminado = Boolean(
    completed &&
      order.event &&
      eventoTerminado(order.event.startsAt, order.event.endsAt) &&
      // Una función que acaba de madrugada sigue recibiendo gente: el pase no se quita antes de su hora de cierre.
      (!order.event.endsAt || Date.parse(order.event.endsAt) < Date.now()),
  );
  const pending = order.status === "PENDING";
  // Abono: cada fecha es una orden, pero se pagó todo junto.
  const abono = order.seasonPass ?? null;
  // Mientras se paga, o si el cobro no dejó boletos, el monto es el de todo el abono; después, el de esta fecha.
  const juntas = Boolean(abono) && (pending || (isFailedStatus(order.status) && !reembolsada));
  const pagado = juntas ? abono!.totalAmount : order.totalAmount;
  const otrasFechas = abono?.orders.filter((o) => o.publicId !== order.publicId) ?? [];
  // Hay eventos que no dejan transferir: el botón llevaba a un «no» del servidor.
  const transfiere =
    completed && !terminado && (await seTransfiere(order.event?.slug));
  const failed = isFailedStatus(order.status);
  // Pagó, pero el lugar ya no existía (apartado vencido o agotado): no es «falló», es «te devolvemos tu dinero».
  const paidNoSeat = failed && Boolean(order.posOps?.paidUnfulfilled);
  const isDemoFlow = gatewayDemo || pendingMeta?.demo === true;
  const recoverEventHref =
    juntas
      ? `/abonos/${abono!.slug}`
      : eventTicketsHref(order.event?.slug);
  // Pasarelas con liga de pago (Mercado Pago, CentumPay): retomar el pago es
  // volver a su liga; Banorte: la página /pago.
  const tieneLiga =
    pendingMeta?.type === "MERCADOPAGO" || pendingMeta?.type === "CENTUMPAY";
  // Regresa del banco: «Completa tu pago» y su botón junto a «Confirmando tu pago…» invitaban a pagar otra vez.
  const confirmando = pending && (pago === "ok" || pago === "pendiente");
  const avisoDelRegreso =
    confirmando || (pending && pago === "error" && Boolean(tieneLiga && pendingMeta?.redirectUrl));
  const paymentHref =
    tieneLiga && pendingMeta?.redirectUrl
      ? pendingMeta.redirectUrl
      : withOrderToken(
          `/orders/${publicId}/pago${order.paymentMethod ? `?method=${order.paymentMethod}` : ""}`,
          orderToken,
        );
  const speiReference =
    pendingMeta?.concept ||
    pendingMeta?.reference ||
    order.pendingPayment?.reference ||
    publicId;
  const oxxoReference =
    pendingMeta?.reference || order.pendingPayment?.reference || publicId;

  const timeline = [
    { id: "order", label: "Orden creada", done: true, current: false },
    {
      id: "pay",
      label: completed
        ? "Pago confirmado"
        : pending
          ? "Esperando pago"
          : paidNoSeat
            ? "Pago recibido, se reembolsa"
            : orderStatusLabel(order.status),
      done: completed,
      current: pending,
    },
    {
      id: "tickets",
      label: completed
        ? "Boletos listos"
        : paidNoSeat
          ? "Sin lugares disponibles"
          : "Entrega de QR",
      done: completed && tickets.length > 0,
      current: completed && tickets.length === 0,
    },
  ];

  return (
    <div className={styles.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        {/* Compra devuelta, evento cancelado o terminado: ya no hay pasos que seguir. */}
        {reembolsada || eventoCancelado || terminado ? null : (
          <PurchaseSteps current={completed ? "done" : "pay"} />
        )}

        <header className={styles.hero}>
          {completed ? (
            <p className={styles.ok}>
              {terminado ? "Evento terminado" : "Compra confirmada"}
            </p>
          ) : eventoCancelado ? (
            <p className={styles.failed}>Evento cancelado</p>
          ) : pending ? (
            <p className={styles.pending}>
              Pago pendiente
              {order.paymentMethod
                ? ` · ${paymentMethodLabel(order.paymentMethod)}`
                : ""}
            </p>
          ) : paidNoSeat ? (
            <p className={styles.pending}>Pago recibido · sin lugares</p>
          ) : (
            <p className={styles.failed}>{orderStatusLabel(order.status)}</p>
          )}
          <h1>
            {completed
              ? terminado
                ? "Gracias por venir"
                : "Tus boletos están listos"
              : eventoCancelado
                ? "Tu evento se canceló"
              : pending
                ? confirmando
                  ? "Ya casi: falta el banco"
                  : "Completa tu pago"
                : paidNoSeat
                  ? "Te devolvemos tu dinero"
                  : order.status === "REFUNDED"
                    ? "Tu orden fue reembolsada"
                    : "Esta compra no se completó"}
          </h1>
          <p className={styles.sub}>
            Orden <code>{order.publicId.slice(0, 8).toUpperCase()}</code>
            {order.buyerEmail ? ` · ${order.buyerEmail}` : ""}
          </p>
        </header>

        {completed && !terminado && order.event?.status === "RESCHEDULED" ? (
          <p className={styles.cambio}>
            <strong>Cambió la fecha:</strong>{" "}
            {fechaDelEvento(order.event.startsAt, order.event.endsAt)}
            <br />
            Tus boletos siguen sirviendo.
          </p>
        ) : null}

        {/* Compra confirmada: lo primero son los pases; en computadora, lo demás va a su lado. */}
        <div
          className={completed && !terminado ? styles.listo : undefined}
          data-uno={tickets.length === 1 ? "" : undefined}
        >
          {completed && !terminado && (
            <div>
              <OrderQrCards
                publicId={order.publicId}
                event={
                  order.event
                    ? {
                        title: order.event.title,
                        startsAt: order.event.startsAt,
                        endsAt: order.event.endsAt,
                        venueName: order.event.venue?.name ?? null,
                        city: order.event.venue?.city ?? null,
                      }
                    : undefined
                }
              />
              <div className={`${styles.actions} ${styles.passActions}`}>
                {cal && (
                  <a
                    className={styles.link}
                    href={cal}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Agregar al calendario
                  </a>
                )}
                {transfiere && (
                  <Link href="/cuenta?transfer=" className={styles.ghost}>
                    Transferir boleto
                  </Link>
                )}
              </div>
            </div>
          )}

          <div>
            {!completed && !eventoCancelado && !reembolsada && !avisoDelRegreso && (
              <section
                className={styles.timeline}
                aria-label="Estado de la compra"
              >
                {/* Pendiente: los pasos de arriba ya dicen en cuál va; aquí queda qué hacer y el botón. */}
                {!pending && (
                  <ol>
                    {timeline.map((step) => (
                      <li
                        key={step.id}
                        className={
                          step.done
                            ? styles.tlDone
                            : step.current
                              ? styles.tlCurrent
                              : styles.tlTodo
                        }
                      >
                        <span>{step.label}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {!failed && (
                  <p className={styles.nextStep} role="status">
                    {nextStepCopy(order, completed, isDemoFlow)}
                  </p>
                )}
                {pending &&
                  order.paymentMethod !== "SPEI" &&
                  order.paymentMethod !== "OXXO" && (
                    <Link href={paymentHref} className={styles.link}>
                      Continuar con el pago
                    </Link>
                  )}
              </section>
            )}

            <PaymentReturnWatcher
              publicId={publicId}
              initialStatus={order.status}
              resumeUrl={tieneLiga ? (pendingMeta?.redirectUrl ?? null) : null}
            />

            {order.event && (
              <section className={styles.eventCard} aria-label="Tu compra">
                <div>
                  <p className={styles.kicker}>Tu compra</p>
                  {/* Con los pases a la vista, evento, fecha y sede ya están en cada boleto. */}
                  {completed && !terminado ? (
                    <h2>
                      {tickets.length}{" "}
                      {tickets.length === 1 ? "boleto" : "boletos"}
                    </h2>
                  ) : (
                    <>
                      <h2>{order.event.title}</h2>
                      <p>{fechaDelEvento(order.event.startsAt, order.event.endsAt)}</p>
                      {order.event.venue && (
                        <p>
                          {order.event.venue.name}
                          {order.event.venue.city
                            ? ` · ${order.event.venue.city}`
                            : ""}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <div className={styles.eventSide}>
                  <strong>{moneyExact(pagado, order.currency)}</strong>
                  {order.paymentMethod && (
                    <span className={styles.methodChip}>
                      {paymentMethodLabel(order.paymentMethod)}
                    </span>
                  )}
                </div>
                {abono && (
                  <p className={styles.cargo}>
                    {completed
                      ? `Parte de ${abono.name}: pagaste ${moneyExact(abono.totalAmount, order.currency)} por ${abono.orders.length} fechas.`
                      : `${abono.name}, ${abono.orders.length} fechas.`}
                  </p>
                )}
                {!juntas && (Number(order.fees) > 0 || (devuelto > 0 && !reembolsada)) && (
                  <p className={styles.cargo}>
                    {Number(order.fees) > 0
                      ? `Incluye ${moneyExact(Number(order.fees), order.currency)} de cargo por servicio. `
                      : ""}
                    {devuelto > 0 && !reembolsada
                      ? `Te devolvimos ${moneyExact(devuelto, order.currency)}.`
                      : ""}
                  </p>
                )}
              </section>
            )}

            {otrasFechas.length > 0 && (
              <section className={styles.section} aria-labelledby="otras-fechas">
                <h2 id="otras-fechas">
                  {completed ? "Tus otras fechas" : "También incluye"}
                </h2>
                <ul className={styles.fechasAbono}>
                  {otrasFechas.map((o) => (
                    <li key={o.publicId}>
                      <div>
                        <strong>{o.event.title}</strong>
                        <span>
                          {o.event.status === "CANCELLED"
                            ? "Cancelado"
                            : fechaDelEvento(o.event.startsAt, o.event.endsAt)}
                        </span>
                      </div>
                      {conBoletos(o.status) ? (
                        <Link
                          href={withOrderToken(
                            `/orders/${o.publicId}`,
                            o.capabilityToken,
                          )}
                          className={styles.ghost}
                          aria-label={`Ver boletos de ${o.event.title}`}
                        >
                          Ver boletos
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {pending &&
              (order.paymentMethod === "SPEI" ||
                order.paymentMethod === "OXXO") && (
                <section className={styles.section}>
                  <h2>Instrucciones de pago</h2>
                  {order.paymentMethod === "SPEI" && (
                    <div className={styles.instructions}>
                      <p>
                        {isDemoFlow
                          ? "Datos de prueba, no transfieras dinero real:"
                          : "Transfiere por SPEI a la siguiente cuenta:"}
                      </p>
                      {pendingMeta?.clabe && (
                        <p>
                          <strong>CLABE:</strong>{" "}
                          <code>{pendingMeta.clabe}</code>
                        </p>
                      )}
                      <p>
                        <strong>Referencia / concepto:</strong>{" "}
                        <code>{speiReference}</code>
                      </p>
                      <p>
                        Monto exacto:{" "}
                        <strong>
                          {moneyExact(pagado, order.currency)}
                        </strong>
                      </p>
                    </div>
                  )}
                  {order.paymentMethod === "OXXO" && (
                    <div className={styles.instructions}>
                      <p>
                        {isDemoFlow
                          ? "Referencia OXXO de prueba:"
                          : "Paga en cualquier OXXO con esta referencia:"}
                      </p>
                      <p>
                        <code>{oxxoReference}</code>
                      </p>
                      <p>
                        Monto exacto:{" "}
                        <strong>
                          {moneyExact(pagado, order.currency)}
                        </strong>
                      </p>
                    </div>
                  )}
                  {isDemoFlow && (
                    <SimulateDemoPaymentButton
                      orderId={order.id}
                      publicId={order.publicId}
                    />
                  )}
                </section>
              )}

            {eventoCancelado && (
              <section className={styles.section}>
                <h2>
                  {Number(order.totalAmount) > 0 ? "Tu dinero" : "¿Qué sigue?"}
                </h2>
                <p className={styles.mutedBlock}>
                  {Number(order.totalAmount) <= 0
                    ? "Tus boletos no tuvieron costo, así que no hay nada que devolver. No tienes que hacer nada."
                    : porDevolver <= 0
                      ? "Ya te devolvimos todo lo que pagaste."
                      : order.channel === "TAQUILLA"
                        ? `Te devolvemos ${moneyExact(porDevolver, order.currency)} en la taquilla donde compraste. Lleva tus boletos.`
                        : `Te devolvemos ${moneyExact(porDevolver, order.currency)}, con el cargo por servicio incluido, al mismo medio de pago. No tienes que hacer nada: te escribimos cuando quede hecho.`}
                </p>
                <div className={styles.actions}>
                  <Link href="/ayuda" className={styles.ghost}>
                    Ayuda
                  </Link>
                </div>
              </section>
            )}

            {failed && (
              <section className={styles.section} aria-live="polite">
                <h2>
                  {paidNoSeat
                    ? "Tu pago llegó cuando ya no había lugar"
                    : reembolsada
                      ? "Tu dinero"
                      : "¿Qué sigue?"}
                </h2>
                <p className={styles.mutedBlock}>
                  {paidNoSeat
                    ? `Recibimos ${moneyExact(pagado, order.currency)}, pero tu apartado ya había vencido y esos boletos se vendieron. No pierdes tu dinero: lo reembolsamos al mismo medio de pago. Guarda tu número de orden: ${order.publicId.slice(0, 8).toUpperCase()}.`
                    : order.status === "REFUNDED"
                      ? `Te devolvimos ${devuelto > 0 ? moneyExact(devuelto, order.currency) : "el dinero"}${order.channel === "TAQUILLA" ? "." : " al mismo medio de pago. El banco puede tardar unos días en mostrarlo."}${Number(order.fees) > 0 && !(devuelto >= Number(order.totalAmount)) ? " El cargo por servicio se devuelve solo si el evento se canceló o no recibiste tu boleto." : ""}`
                      : "Esta orden ya no se puede pagar. Elige tus boletos de nuevo."}
                </p>
                <div className={styles.actions}>
                  {order.event?.status !== "CANCELLED" && (
                    <Link href={recoverEventHref} className={styles.link}>
                      Elegir boletos de nuevo
                    </Link>
                  )}
                  <Link href="/ayuda" className={styles.ghost}>
                    Ayuda
                  </Link>
                </div>
              </section>
            )}

            {completed && (
              <section className={styles.help} aria-label="Ayuda post-compra">
                <h2>¿Necesitas ayuda?</h2>
                <ul>
                  <li>
                    <strong>Tus boletos:</strong> el correo de confirmación te
                    trae a esta página. Si no llegó,{" "}
                    <Link href="/recuperar">recupéralos aquí</Link>.
                  </li>
                  <li>
                    <strong>Acceso, pago o entrega:</strong> revisa{" "}
                    <Link href="/ayuda">Ayuda</Link>.
                  </li>
                </ul>
              </section>
            )}

            {completed && (
              <div className={styles.actions}>
                <Link href="/cuenta" className={styles.ghost}>
                  Ver todos mis boletos
                </Link>
                {!terminado && (
                  <Link href={recoverEventHref} className={styles.ghost}>
                    Comprar más boletos
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
