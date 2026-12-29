'use client';

import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Button, Input } from '@boletera/ui';
import { SiteHeader } from '@/components/SiteHeader';
import { HoldCountdown } from '@/components/HoldCountdown';
import { PagoPendienteAviso } from '@/components/PagoPendienteAviso';
import { SugerenciaCorreo } from '@/components/SugerenciaCorreo';
import { PriceBreakdown } from '@/components/storefront/PriceBreakdown';
import { FotoEvento } from '@/components/storefront/FotoEvento';
import { PurchaseSteps } from '@/components/storefront/PurchaseSteps';
import { eventTicketsHref } from '@/lib/purchase-routes';
import { ApiError, api, compraPendiente, isPriceChanged } from '@/lib/api';
import { configPagoLista, pideConfigPago } from '@/lib/apartar';
import { getStoredUser } from '@/lib/auth';
import { llaveDeCuenta } from '@/lib/sesion';
import { normalizeCartItem, useCartStore, type CartItem } from '@/lib/cart-store';
import {
  buildIdempotencySeed,
  hasCheckoutErrors,
  newIdempotencyKey,
  paymentErrorMessage,
  validateCheckoutForm,
  type CheckoutFormErrors,
} from '@/lib/checkout-guards';
import { fechaDelEvento, moneyExact } from '@/lib/format';
import { compradorGuardado, guardaComprador, guardaIntento, intentoGuardado } from '@/lib/compra-en-curso';
import { origenGuardado } from '@/lib/origen';
import { recordarPago, yaEnUnaOrden } from '@/lib/pago-pendiente';
import { rememberOrderToken, withOrderToken } from '@/lib/order-access';
import { useTarda } from '@/lib/use-tarda';
import {
  isMercadoPagoOnlineReady,
  type CartPricing,
  type GatewayConfig,
  type PaymentAction,
} from '@/lib/storefront-types';
import {
  needsAttendeeData,
  validateAttendees,
  type Attendee,
  type CheckoutBuyerFields,
} from '@boletera/shared';
import { AttendeeFields } from './AttendeeFields';
import styles from './checkout.module.scss';

type OrderCreationResponse = {
  publicId: string;
  /** Llave del comprador invitado para leer su orden, QR y PDF (sin ella la API da 401). */
  capabilityToken?: string;
  paymentAction?: PaymentAction | null;
};

type RequestState = 'idle' | 'loading' | 'ready' | 'error';

/** Un solo camino en línea: la pasarela de la tienda (el medio se elige allá). */
const CHECKOUT_PAYMENT_METHOD = 'CARD' as const;

function CheckoutForm() {
  const params = useSearchParams();
  const router = useRouter();
  const eventId = params.get('eventId') ?? '';
  const offerId = params.get('offerId') ?? '';
  const urlHoldIdsValue = params.get('holdIds') ?? '';
  const urlHoldIds = useMemo(
    () => urlHoldIdsValue.split(',').filter(Boolean),
    [urlHoldIdsValue],
  );
  const [storedUser] = useState(() => getStoredUser());
  const enCarrito = useCartStore((s) => s.items.find((i) => i.eventId === eventId));
  /** La orden ya se hizo y se está abriendo el banco: el resumen se queda como estaba y el botón no revive. */
  const [salida, setSalida] = useState<{ cart?: CartItem; url?: string } | null>(null);
  const rawCart = salida ? salida.cart : enCarrito;
  const cartItem = useMemo(
    () => (rawCart ? normalizeCartItem(rawCart) : null),
    [rawCart],
  );
  const orderLines = useMemo(
    () =>
      cartItem?.lines?.length
        ? cartItem.lines
        : offerId && urlHoldIds.length
          ? [{ offerId, holdIds: urlHoldIds, quantity: urlHoldIds.length }]
          : [],
    [cartItem, offerId, urlHoldIds],
  );
  const holdIds = useMemo(() => orderLines.flatMap((line) => line.holdIds), [orderLines]);
  const cartExpires = cartItem?.expiresAt;
  const expiresAt = cartExpires || params.get('expiresAt') || null;
  // Ya vencida al abrir (el servidor también lo ve): el aviso sale desde el primer pintado y la página no brinca.
  const [holdExpired, setHoldExpired] = useState(
    () => !!expiresAt && Date.parse(expiresAt) <= Date.now(),
  );
  const [name, setName] = useState(
    () => `${storedUser?.firstName ?? ''} ${storedUser?.lastName ?? ''}`.trim(),
  );
  const [email, setEmail] = useState(() => storedUser?.email ?? '');
  const [fieldErrors, setFieldErrors] = useState<CheckoutFormErrors>({});
  const [promo, setPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [promoValid, setPromoValid] = useState(false);
  const [promoLoading, setPromoLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pricing, setPricing] = useState<CartPricing | null>(null);
  const [pricingState, setPricingState] = useState<RequestState>('idle');
  /** Sube cuando el API avisa que el precio cambió: vuelve a pedir el desglose. */
  const [pricingRound, setPricingRound] = useState(0);
  const [error, setError] = useState('');
  const [gatewayInfo, setGatewayInfo] = useState<GatewayConfig | null>(configPagoLista);
  const [buyerFields, setBuyerFields] = useState<CheckoutBuyerFields | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [attendeeErrors, setAttendeeErrors] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);
  const idempotencyRef = useRef<{ seed: string; key: string } | null>(null);
  const [gatewayRound, setGatewayRound] = useState(0);
  const [fieldsRound, setFieldsRound] = useState(0);
  /** Estos boletos ya son de una orden: no se ofrece pagarlos otra vez. */
  const [enOrden, setEnOrden] = useState(false);
  const [pendiente, setPendiente] = useState<string | null>(null);
  const enviando = useTarda(loading && !salida);
  const abriendo = useTarda(Boolean(salida));
  const handleHoldExpire = useCallback(() => setHoldExpired(true), []);

  // Regresar o recargar borraba lo escrito.
  useEffect(() => {
    const c = compradorGuardado();
    if (c?.name) setName(c.name);
    if (c?.email) setEmail(c.email);
  }, []);
  useEffect(() => guardaComprador({ name, email }), [name, email]);

  useEffect(() => {
    const revisa = () => setEnOrden(yaEnUnaOrden(holdIds));
    revisa();
    // «Atrás» desde el banco devuelve la página congelada, con el botón en «Un momento…».
    const alVolver = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      submittingRef.current = false;
      setLoading(false);
      setSalida(null);
      revisa();
    };
    window.addEventListener('pageshow', alVolver);
    window.addEventListener('storage', revisa); // se pagó en otra pestaña
    return () => {
      window.removeEventListener('pageshow', alVolver);
      window.removeEventListener('storage', revisa);
    };
  }, [holdIds]);

  // Datos por boleto que pide el evento. Si la consulta falla se repite: sin los campos, el API rechaza la compra
  // por datos que la página no deja escribir.
  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    let reloj = 0;
    api<CheckoutBuyerFields>(`/discovery/checkout-fields/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
      espera: 12_000,
    })
      .then((f) => setBuyerFields(f && needsAttendeeData(f) ? f : null))
      .catch(() => {
        if (!controller.signal.aborted) reloj = window.setTimeout(() => setFieldsRound((n) => n + 1), 5000);
      });
    return () => {
      controller.abort();
      window.clearTimeout(reloj);
    };
  }, [eventId, fieldsRound]);

  const ticketCount = holdIds.length;
  useEffect(() => {
    if (!buyerFields) return;
    setAttendees((prev) =>
      Array.from({ length: ticketCount }, (_, i) =>
        prev[i] ?? {
          name: i === 0 ? name : '',
          idNumber: '',
          answers: buyerFields.questions.map(() => ''),
        },
      ),
    );
    // name solo siembra el primer boleto; no se sigue al escribir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyerFields, ticketCount]);

  function patchAttendee(index: number, patch: Partial<Attendee>) {
    setAttendees((prev) => prev.map((a, i) => (i === index ? { ...a, ...patch } : a)));
    setAttendeeErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        for (const k of Object.keys(next)) if (k.startsWith(`${index}:${key}`)) delete next[k];
      }
      return next;
    });
  }

  useEffect(() => {
    let vivo = true;
    pideConfigPago()
      .then((data) => vivo && setGatewayInfo(data))
      .catch(() => {
        if (!vivo) return;
        setGatewayInfo({
          gateway: 'UNKNOWN',
          settlement: '',
          demo: false,
          buyerNote:
            'No pudimos comprobar el pago en línea. Revisa tu conexión: lo intentamos de nuevo cada pocos segundos.',
        });
      });
    return () => {
      vivo = false;
    };
  }, [gatewayRound]);

  // Un corte de red no debe dejar el pago muerto mientras corre el apartado: se vuelve a pedir solo lo que falló.
  const sinPasarela = gatewayInfo?.gateway === 'UNKNOWN';
  const reintentar = useCallback(() => {
    if (sinPasarela) setGatewayRound((n) => n + 1);
    if (pricingState === 'error') setPricingRound((n) => n + 1);
  }, [sinPasarela, pricingState]);
  useEffect(() => {
    if (!sinPasarela && pricingState !== 'error') return;
    const id = window.setTimeout(reintentar, 5000);
    window.addEventListener('online', reintentar);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('online', reintentar);
    };
  }, [sinPasarela, pricingState, reintentar, gatewayInfo]);

  // Solo el código ya aplicado cambia el precio: antes cada letra escrita volvía a pedir el desglose.
  const codigo = promoValid ? promo.trim() : undefined;
  const linesKey = useMemo(
    () => orderLines.map((line) => `${line.offerId}:${line.holdIds.join(',')}`).join('|'),
    [orderLines],
  );

  useEffect(() => {
    if (!eventId || !orderLines.length) {
      setPricing(null);
      setPricingState('idle');
      return;
    }
    const controller = new AbortController();
    const items = orderLines.map((l) => ({
      offerId: l.offerId,
      quantity: l.holdIds.length || l.quantity || 1,
    }));
    setPricingState('loading');
    api<CartPricing>('/pricing/calculate-cart', {
      method: 'POST',
      signal: controller.signal,
      espera: 12_000,
      body: JSON.stringify({
        eventId,
        items,
        promotionCode: codigo,
      }),
    })
      .then((nextPricing) => {
        setPricing(nextPricing);
        setPricingState('ready');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPricing(null);
        setPricingState('error');
      });
    return () => controller.abort();
  }, [eventId, linesKey, orderLines, codigo, pricingRound]);

  async function validatePromo() {
    const normalizedPromo = promo.trim();
    if (!normalizedPromo || !eventId || promoLoading) return;
    setPromoLoading(true);
    setPromoMsg(null);
    try {
      const body = await api<{ valid?: boolean; reason?: string }>('/campaigns/validate-code', {
        method: 'POST',
        espera: 15_000,
        body: JSON.stringify({
          code: normalizedPromo,
          eventId,
          userId: email.trim() || 'guest',
        }),
      });
      if (body.valid === false) {
        setPromoValid(false);
        setPromoMsg(body.reason || 'El código no es válido o ya expiró.');
        return;
      }
      setPromo(normalizedPromo);
      setPromoValid(true);
      setError('');
      setPromoMsg('Código aplicado correctamente.');
    } catch (e) {
      setPromoValid(false);
      const status = e instanceof ApiError ? e.status : 0;
      setPromoMsg(
        status >= 400 && status < 500 && status !== 429
          ? 'El código no es válido o ya expiró. Revisa e intenta de nuevo.'
          : 'No pudimos validar el código. Revisa tu conexión e intenta de nuevo.',
      );
    } finally {
      setPromoLoading(false);
    }
  }

  function ensureIdempotencyKey(): string {
    const seed = buildIdempotencySeed({
      eventId,
      holdIds,
      email,
    });
    if (idempotencyRef.current?.seed !== seed) {
      const antes = intentoGuardado();
      idempotencyRef.current = antes?.seed === seed ? antes : { seed, key: newIdempotencyKey() };
      guardaIntento(idempotencyRef.current);
    }
    return idempotencyRef.current.key;
  }

  function olvidaIntento() {
    idempotencyRef.current = null;
    guardaIntento(null);
  }

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || loading) return;

    const errors = validateCheckoutForm({
      name,
      email,
      holdIds,
      holdExpired,
    });
    setFieldErrors(errors);
    const attendeeCheck = buyerFields
      ? validateAttendees(buyerFields, attendees, ticketCount)
      : { value: [], errors: [] };
    setAttendeeErrors(
      Object.fromEntries(attendeeCheck.errors.map((e) => [`${e.index}:${e.field}`, e.message])),
    );
    if (attendeeCheck.errors.length && !hasCheckoutErrors(errors)) {
      setError('Revisa los datos de cada boleto marcados en rojo.');
      const { index, field } = attendeeCheck.errors[0]!;
      const campo = field === 'idNumber' ? 'id' : field.replace('answers.', 'q');
      document.getElementById(`attendee-${index}-${campo}`)?.focus();
      return;
    }
    if (hasCheckoutErrors(errors)) {
      setError(errors.holds ?? 'Revisa los datos marcados e inténtalo de nuevo.');
      // En el teléfono el campo quedó arriba, fuera de la vista: se lleva ahí.
      document.getElementById(errors.name ? 'checkout-name' : 'checkout-email')?.focus();
      return;
    }
    if (promo.trim() && !promoValid) {
      setPromoMsg('Toca «Aplicar» para usar tu código, o bórralo para pagar sin descuento.');
      setError('Tienes un código de descuento sin aplicar.');
      document.getElementById('checkout-promo')?.focus();
      return;
    }
    if (!eventId || !orderLines.length) {
      setError('No hay boletos reservados. Vuelve a elegir para continuar.');
      return;
    }
    if (!isMercadoPagoOnlineReady(gatewayInfo)) {
      setError(
        gatewayInfo?.buyerNote ??
          'Pago en línea no disponible. Compra en taquilla o vuelve más tarde.',
      );
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setError('');
    setPendiente(null);
    let saliendo = false;

    try {
      const idempotencyKey = ensureIdempotencyKey();
      const source = origenGuardado();
      const order = await api<OrderCreationResponse>('/orders', {
        method: 'POST',
        // Abrir el cobro con el banco puede tardar más que lo demás.
        espera: 45_000,
        headers: {
          'Idempotency-Key': idempotencyKey,
          // Con la llave vencida la compra entraba como la de un visitante y no salía en «Mi cuenta».
          ...(await llaveDeCuenta()),
        },
        body: JSON.stringify({
          eventId,
          items: orderLines.map((l) => ({ offerId: l.offerId, holdIds: l.holdIds })),
          holdIds,
          buyerName: name.trim(),
          buyerEmail: email.trim().toLowerCase(),
          ...(attendeeCheck.value.length ? { attendees: attendeeCheck.value } : {}),
          paymentMethod: CHECKOUT_PAYMENT_METHOD,
          promotionCode: codigo,
          ...(source ? { source } : {}),
          // El total que ve el comprador: si cambió, el API avisa en vez de cobrar otra cosa.
          expectedTotal: pricingState === 'ready' && pricing ? Number(pricing.total) : undefined,
        }),
      });

      // Se guarda antes de salir a la pasarela: al volver, la orden se lee con esta llave.
      rememberOrderToken(order.publicId, order.capabilityToken);
      recordarPago(order.publicId, eventId, holdIds);
      saliendo = true;
      setSalida({ cart: enCarrito, url: order.paymentAction?.redirectUrl });
      // Las reservas ya son de la orden: el carrito no debe seguir ofreciéndolas (ni liberarlas).
      useCartStore.getState().forgetEvent(eventId);

      if (order.paymentAction) {
        const action = order.paymentAction;
        if (action.redirectUrl) {
          window.location.href = action.redirectUrl;
          return;
        }
        router.push(withOrderToken(`/orders/${order.publicId}/pago`, order.capabilityToken));
        return;
      }

      router.push(withOrderToken(`/orders/${order.publicId}`, order.capabilityToken));
    } catch (e) {
      if (isPriceChanged(e)) {
        olvidaIntento();
        setPricingRound((n) => n + 1);
        setError('El precio cambió mientras comprabas. Revisa el total nuevo y vuelve a confirmar tu pago.');
        return;
      }
      const otra = compraPendiente(e);
      if (otra) {
        rememberOrderToken(otra.publicId, otra.capabilityToken);
        recordarPago(otra.publicId, eventId, []);
        setPendiente(withOrderToken(`/orders/${otra.publicId}`, otra.capabilityToken));
        setError(e instanceof Error ? e.message : '');
        return;
      }
      // El API pide datos por boleto que aquí no alcanzaron a cargar.
      if (!buyerFields && (e as { body?: { code?: string } }).body?.code === 'ATTENDEE_DATA') {
        setFieldsRound((n) => n + 1);
      }
      const detail = paymentErrorMessage(e);
      setError(detail);
      if (
        e instanceof ApiError &&
        (e.isConflict ||
          detail.toLowerCase().includes('expir') ||
          detail.toLowerCase().includes('disponible'))
      ) {
        // Rotate key on conflict / inventory change so a corrected retry is a new attempt.
        olvidaIntento();
      }
    } finally {
      // Camino al banco el botón sigue ocupado: revivía y se podía pagar dos veces.
      if (!saliendo) {
        submittingRef.current = false;
        setLoading(false);
      }
    }
  }

  const seatLabels = useMemo(
    () => cartItem?.lines?.flatMap((l) => l.seatLabels ?? []) ?? cartItem?.seatLabels ?? [],
    [cartItem],
  );
  const currency = cartItem?.currency || 'MXN';
  const demo = gatewayInfo?.demo === true;
  const mpReady = isMercadoPagoOnlineReady(gatewayInfo);
  const paymentsBlocked = gatewayInfo !== null && !mpReady;
  const canSubmit =
    !loading &&
    !holdExpired &&
    mpReady &&
    holdIds.length > 0 &&
    Boolean(eventId) &&
    orderLines.length > 0;
  // Cada tienda cobra con su pasarela: el nombre viene de la API.
  const payName =
    gatewayInfo?.gatewayName ||
    (gatewayInfo?.gateway === 'MERCADOPAGO' ? 'Mercado Pago' : 'nuestro proveedor de pagos');
  const recoverHref = eventTicketsHref(cartItem?.slug);
  // «Cambiar boletos» suelta estos y vuelve a elegir, sin pasar por el carrito.
  function changeTickets() {
    const { items, removeAt } = useCartStore.getState();
    const index = items.findIndex((i) => i.eventId === eventId);
    if (index >= 0) removeAt(index);
    router.push(recoverHref);
  }
  const payLabel = !mpReady
    ? gatewayInfo === null || sinPasarela
      ? 'Comprobando pago…'
      : 'Pago en línea no disponible'
    : `${demo ? 'Hacer pago de prueba' : 'Pagar'}${pricing ? ` ${moneyExact(pricing.total, currency)}` : ''}`;

  // Sin boletos vigentes no hay nada que pagar: se explica y se da un solo camino, sin formulario.
  if (!salida && (enOrden || holdExpired || !holdIds.length)) {
    return (
      <div className={styles.shell} data-fondo-liso="">
        <SiteHeader theme="dark" />
        <main className={styles.page}>
          <PagoPendienteAviso>
            <section className={styles.empty} role="status">
              <FotoEvento />
              <h1>{holdExpired && !enOrden ? 'Tu reserva venció' : 'Primero elige tus boletos'}</h1>
              <p>
                {holdExpired && !enOrden
                  ? 'Se acabó el tiempo y los boletos volvieron a la venta. No se te cobró nada.'
                  : 'No tienes boletos apartados para pagar.'}
              </p>
              <Link href={recoverHref} className={styles.emptyCta}>
                Elegir boletos
              </Link>
            </section>
          </PagoPendienteAviso>
        </main>
      </div>
    );
  }

  return (
    <div className={styles.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <PurchaseSteps current="pay" />

        <header className={styles.hero}>
          <h1>Paga tus boletos</h1>
        </header>

        <HoldCountdown expiresAt={expiresAt} onExpire={handleHoldExpire} />
        {paymentsBlocked && (
          <p className={styles.error} role="alert">
            {gatewayInfo?.buyerNote ??
              'El pago en línea aún no está disponible. Vuelve más tarde.'}{' '}
            {!sinPasarela && <Link href={recoverHref}>Volver a boletos</Link>}
          </p>
        )}
        {fieldErrors.holds && (
          <p className={styles.error} role="alert">
            {fieldErrors.holds}
          </p>
        )}

        <div className={styles.layout}>
          <form className={styles.formCol} aria-label="Datos de pago" onSubmit={pay} noValidate>
            {demo && (
              <p className={`${styles.banorteNote} ${styles.banorteDemo}`} role="status">
                Tienda en modo de prueba: no se cobra nada.
              </p>
            )}

            <div className={styles.fieldGrid}>
              <Input
                id="checkout-name"
                label="Nombre completo"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                autoComplete="name"
                name="name"
                required
                requiredMark
                error={fieldErrors.name}
                disabled={loading}
              />
              <div>
                <Input
                  id="checkout-email"
                  label="Correo"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  autoComplete="email"
                  name="email"
                  inputMode="email"
                  required
                  requiredMark
                  error={fieldErrors.email}
                  hint="Aquí te llegan los boletos. No necesitas cuenta."
                  disabled={loading}
                />
                <SugerenciaCorreo correo={email} onCorregir={setEmail} />
              </div>
            </div>

            {buyerFields && (
              <AttendeeFields
                fields={buyerFields}
                value={attendees}
                errors={attendeeErrors}
                disabled={loading}
                onChange={patchAttendee}
              />
            )}

            <details className={styles.promo}>
              <summary>¿Tienes un código de descuento?</summary>
              <div className={styles.promoRow}>
                <input
                  id="checkout-promo"
                  value={promo}
                  onChange={(e) => {
                    setPromo(e.target.value);
                    setPromoValid(false);
                    setPromoMsg(null);
                    setError('');
                  }}
                  // Enter aplica el código; antes mandaba a pagar sin el descuento.
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    void validatePromo();
                  }}
                  placeholder="Escribe tu código"
                  aria-label="Código de descuento"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={loading}
                  aria-describedby={promoMsg ? 'checkout-promo-msg' : undefined}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={validatePromo}
                  disabled={!promo.trim() || promoLoading || loading}
                  aria-busy={promoLoading}
                >
                  {promoLoading ? 'Revisando…' : 'Aplicar'}
                </Button>
              </div>
              {promoMsg && (
                <span
                  id="checkout-promo-msg"
                  className={promoValid ? styles.promoOk : styles.promoErr}
                  role="status"
                >
                  {promoMsg}
                </span>
              )}
            </details>

            {error && (
              <div className={styles.errorBox} role="alert" aria-live="assertive">
                <p>{error}</p>
                {(pendiente || /disponible|expir|apartad|reserv|quedan|elige/i.test(error)) && (
                  <div className={styles.errorActions}>
                    {pendiente && <Link href={pendiente}>Terminar mi pago</Link>}
                    <Link href={recoverHref}>Elegir otros boletos</Link>
                  </div>
                )}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className={styles.pay}
              disabled={!canSubmit}
              loading={loading}
              loadingLabel="Un momento…"
            >
              {payLabel}
            </Button>

            {(enviando || abriendo) && (
              <p className={styles.fine} role="status">
                {!abriendo ? (
                  'Tu conexión está lenta. Tu compra va en camino: no cierres esta página.'
                ) : salida?.url ? (
                  <>
                    La página de pago está tardando. <a href={salida.url}>Ábrela aquí</a>.
                  </>
                ) : (
                  'Ya casi. Estamos abriendo tu compra.'
                )}
              </p>
            )}
            <p className={styles.fine}>
              {!demo && mpReady && `El pago se hace en la página segura de ${payName}. `}
              Al continuar aceptas los <Link href="/terminos">términos</Link> y el{' '}
              <Link href="/privacidad">aviso de privacidad</Link>.
            </p>
          </form>

          <aside className={styles.summaryCol} aria-label="Resumen del pedido">
            {cartItem ? (
              <div className={styles.lineItems}>
                <div className={styles.lineHead}>
                  <div>
                    <h2>{cartItem.eventTitle}</h2>
                    {cartItem.startsAt && <p className={styles.lineMeta}>{fechaDelEvento(cartItem.startsAt, cartItem.endsAt, 'corta')}</p>}
                    {cartItem.venueName && (
                      <p className={styles.lineMeta}>
                        {[cartItem.venueName, cartItem.venueCity].filter(Boolean).join(', ')}
                      </p>
                    )}
                  </div>
                  <button type="button" className={styles.backCart} onClick={changeTickets} disabled={loading} aria-label="Cambiar boletos">
                    Cambiar
                  </button>
                </div>
                {orderLines.length > 0 && (
                  <ul className={styles.zoneList}>
                    {orderLines.map((line) => (
                      <li key={line.offerId}>
                        <span>{('offerName' in line && line.offerName) || 'Zona'}</span>
                        <em>×{line.holdIds.length || line.quantity || 1}</em>
                      </li>
                    ))}
                  </ul>
                )}
                {/* Solo con asiento numerado: en acceso general la etiqueta repetía el nombre del boleto. */}
                {seatLabels.some((label) => !orderLines.some((l) => 'offerName' in l && l.offerName === label)) ? (
                  <ul className={styles.seatList}>
                    {seatLabels.map((label, i) => (
                      <li key={`${label}-${i}`}>{label}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <div className={styles.lineItems}>
                <h2>
                  {holdIds.length} boleto{holdIds.length === 1 ? '' : 's'}
                </h2>
                <p className={styles.lineMeta}>Boletos apartados para ti</p>
              </div>
            )}

            <div className={styles.summary} aria-live="polite">
              {pricingState === 'error' && (
                <p className={styles.summaryStatus}>
                  No pudimos calcular el total. Revisa tu conexión: se vuelve a intentar solo.
                </p>
              )}
              <PriceBreakdown
                pricing={pricing}
                currency={currency}
                loading={pricingState === 'loading'}
              />
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.shell} data-fondo-liso="">
          <SiteHeader theme="dark" />
          <main className={styles.page}>
            <p role="status">Cargando tu compra…</p>
          </main>
        </div>
      }
    >
      <CheckoutForm />
    </Suspense>
  );
}
