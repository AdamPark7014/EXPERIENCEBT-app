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
import {
} from '@boletera/shared';
import { SiteHeader } from '@/components/SiteHeader';
import { HoldCountdown } from '@/components/HoldCountdown';
import { PriceBreakdown } from '@/components/storefront/PriceBreakdown';
import { PurchaseSteps } from '@/components/storefront/PurchaseSteps';
import { TICKETS_HREF } from '@/lib/purchase-routes';
import { API_BASE, ApiError, api, isPriceChanged } from '@/lib/api';
import { authHeaders, getStoredUser } from '@/lib/auth';
import { normalizeCartItem, useCartStore } from '@/lib/cart-store';
import {
  buildIdempotencySeed,
  hasCheckoutErrors,
  newIdempotencyKey,
  paymentErrorMessage,
  validateCheckoutForm,
  type CheckoutFormErrors,
} from '@/lib/checkout-guards';
import { dateTime, moneyExact } from '@/lib/format';
import { rememberOrderToken, withOrderToken } from '@/lib/order-access';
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

/** Un solo camino online: Mercado Pago Checkout Pro (elige medio allá). */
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
  const rawCart = useCartStore((s) => s.items.find((i) => i.eventId === eventId));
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
  const expiresAt = params.get('expiresAt') || cartExpires || null;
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
  const [gatewayInfo, setGatewayInfo] = useState<GatewayConfig | null>(null);
  const [buyerFields, setBuyerFields] = useState<CheckoutBuyerFields | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [attendeeErrors, setAttendeeErrors] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);
  const idempotencyRef = useRef<{ seed: string; key: string } | null>(null);
  const handleHoldExpire = useCallback(() => setHoldExpired(true), []);

  // Datos por boleto que pide el evento. Si la consulta falla se sigue sin ellos:
  // el API revisa de nuevo y explica qué falta.
  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    fetch(`${API_BASE}/discovery/checkout-fields/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((r) => (r.ok ? (r.json() as Promise<CheckoutBuyerFields>) : null))
      .then((f) => setBuyerFields(f && needsAttendeeData(f) ? f : null))
      .catch(() => undefined);
    return () => controller.abort();
  }, [eventId]);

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
    const controller = new AbortController();
    fetch(`${API_BASE}/payments/config`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((r) => (r.ok ? (r.json() as Promise<GatewayConfig>) : null))
      .then((data) => {
        setGatewayInfo(
          data ?? {
            gateway: 'UNKNOWN',
            settlement: '',
            demo: false,
            buyerNote:
              'No pudimos comprobar el pago en línea. Inténtalo de nuevo o compra en taquilla.',
          },
        );
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setGatewayInfo({
          gateway: 'UNKNOWN',
          settlement: '',
          demo: false,
          buyerNote:
            'No pudimos comprobar el pago en línea. Inténtalo de nuevo o compra en taquilla.',
        });
      });
    return () => controller.abort();
  }, []);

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
    fetch(`${API_BASE}/pricing/calculate-cart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
      body: JSON.stringify({
        eventId,
        items,
        promotionCode: promoValid ? promo.trim() : undefined,
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('pricing');
        return response.json() as Promise<CartPricing>;
      })
      .then((nextPricing) => {
        setPricing(nextPricing);
        setPricingState('ready');
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === 'AbortError') return;
        setPricing(null);
        setPricingState('error');
      });
    return () => controller.abort();
  }, [eventId, linesKey, orderLines, promo, promoValid, pricingRound]);

  async function validatePromo() {
    const normalizedPromo = promo.trim();
    if (!normalizedPromo || !eventId || promoLoading) return;
    setPromoLoading(true);
    setPromoMsg(null);
    try {
      const res = await fetch(`${API_BASE}/campaigns/validate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          code: normalizedPromo,
          eventId,
          userId: email.trim() || 'guest',
        }),
      });
      if (!res.ok) {
        setPromoValid(false);
        setPromoMsg('El código no es válido o ya expiró. Revisa e intenta de nuevo.');
        return;
      }
      const body = (await res.json()) as { valid?: boolean; reason?: string };
      if (body.valid === false) {
        setPromoValid(false);
        setPromoMsg(body.reason || 'El código no es válido o ya expiró.');
        return;
      }
      setPromo(normalizedPromo);
      setPromoValid(true);
      setPromoMsg('Código aplicado correctamente.');
    } catch {
      setPromoValid(false);
      setPromoMsg('No pudimos validar el código. Revisa tu conexión e intenta de nuevo.');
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
      idempotencyRef.current = { seed, key: newIdempotencyKey() };
    }
    return idempotencyRef.current.key;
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
      return;
    }
    if (hasCheckoutErrors(errors)) {
      setError(errors.holds ?? 'Revisa los datos marcados e inténtalo de nuevo.');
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

    try {
      const idempotencyKey = ensureIdempotencyKey();
      const order = await api<OrderCreationResponse>('/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
          ...authHeaders(),
        },
        body: JSON.stringify({
          eventId,
          items: orderLines.map((l) => ({ offerId: l.offerId, holdIds: l.holdIds })),
          holdIds,
          buyerName: name.trim(),
          buyerEmail: email.trim().toLowerCase(),
          ...(attendeeCheck.value.length ? { attendees: attendeeCheck.value } : {}),
          paymentMethod: CHECKOUT_PAYMENT_METHOD,
          promotionCode: promoValid ? promo.trim() : undefined,
          // El total que ve el comprador: si cambió, el API avisa en vez de cobrar otra cosa.
          expectedTotal: pricingState === 'ready' && pricing ? Number(pricing.total) : undefined,
        }),
      });

      // Se guarda antes de salir a la pasarela: al volver, la orden se lee con esta llave.
      rememberOrderToken(order.publicId, order.capabilityToken);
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
        idempotencyRef.current = null;
        setPricingRound((n) => n + 1);
        setError('El precio cambió mientras comprabas. Revisa el total nuevo y vuelve a confirmar tu pago.');
        return;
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
        idempotencyRef.current = null;
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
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
    (gatewayInfo?.gateway === 'MERCADOPAGO' ? 'Mercado Pago' : 'la pasarela del evento');
  const payHint = demo
    ? 'Simulación local sin cargo real ni datos de tarjeta.'
    : `Serás redirigido a ${payName} para completar tu pago de forma segura.`;
  const recoverHref = TICKETS_HREF;
  const payLabel = !mpReady
    ? gatewayInfo === null
      ? 'Comprobando pago…'
      : 'Pago en línea no disponible'
    : demo
      ? `Simular pago${pricing ? ` ${moneyExact(pricing.total, currency)}` : ''}`
      : `Pagar con ${payName}${pricing ? ` ${moneyExact(pricing.total, currency)}` : ''}`;

  return (
    <div className={styles.shell}>
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <PurchaseSteps current="pay" />

        <header className={styles.hero}>
          <h1>Completa tu compra</h1>
          <p>
            {/* El modo de prueba ya lo dice el aviso del formulario y el botón: aquí no se repite. */}
            {paymentsBlocked
              ? `Pago en línea pendiente · ${holdIds.length} boleto${holdIds.length === 1 ? '' : 's'}`
              : `${holdIds.length} boleto${holdIds.length === 1 ? '' : 's'}${cartItem?.eventTitle ? ` · ${cartItem.eventTitle}` : ''}`}
            {!storedUser ? ' · Compra como invitado' : ''}
          </p>
        </header>

        <HoldCountdown expiresAt={expiresAt} onExpire={handleHoldExpire} />
        {paymentsBlocked && (
          <p className={styles.error} role="alert">
            {gatewayInfo?.buyerNote ??
              'El pago en línea aún no está disponible. Vuelve más tarde.'}{' '}
            <Link href={recoverHref}>Volver a boletos</Link>
          </p>
        )}
        {holdExpired && (
          <p className={styles.error} role="alert">
            Tu reserva expiró y los boletos se liberaron.{' '}
            <Link href={recoverHref}>Volver a elegir boletos</Link>
          </p>
        )}
        {!holdIds.length && !holdExpired && (
          <p className={styles.error} role="alert">
            No encontramos boletos apartados para esta compra.
            <span className={styles.errorLinks}>
              <Link href="/cart">Regresar al carrito</Link>
              <Link href={recoverHref}>Elegir boletos de nuevo</Link>
            </span>
          </p>
        )}
        {fieldErrors.holds && !holdExpired && holdIds.length > 0 && (
          <p className={styles.error} role="alert">
            {fieldErrors.holds}
          </p>
        )}

        <div className={styles.layout}>
          <form className={styles.formCol} aria-label="Datos de pago" onSubmit={pay} noValidate>
            {gatewayInfo && (
              <p
                className={`${styles.banorteNote} ${demo ? styles.banorteDemo : ''}`}
                role={demo ? 'status' : undefined}
              >
                {gatewayInfo.buyerNote ?? gatewayInfo.settlement}
                {gatewayInfo.accountClabeMasked
                  ? ` · CLABE ${gatewayInfo.accountClabeMasked}`
                  : ''}
              </p>
            )}

            <div className={styles.fieldGrid}>
              <Input
                id="checkout-name"
                label="Nombre completo"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                autoComplete="name"
                name="name"
                required
                requiredMark
                error={fieldErrors.name}
                disabled={loading || holdExpired}
              />
              <Input
                id="checkout-email"
                label="Correo"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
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
                hint="Aquí enviamos tus boletos y el comprobante. No necesitas cuenta."
                disabled={loading || holdExpired}
              />
            </div>

            {buyerFields && (
              <AttendeeFields
                fields={buyerFields}
                value={attendees}
                errors={attendeeErrors}
                disabled={loading || holdExpired}
                onChange={patchAttendee}
              />
            )}

            <div className={styles.promoLabel}>
              <label htmlFor="checkout-promo">Código promocional</label>
              <div className={styles.promoRow}>
                <input
                  id="checkout-promo"
                  value={promo}
                  onChange={(e) => {
                    setPromo(e.target.value);
                    setPromoValid(false);
                    setPromoMsg(null);
                  }}
                  placeholder="Opcional"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={loading || holdExpired}
                  aria-describedby={promoMsg ? 'checkout-promo-msg' : undefined}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={validatePromo}
                  disabled={!promo.trim() || promoLoading || loading || holdExpired}
                  aria-busy={promoLoading}
                >
                  {promoLoading ? 'Validando…' : 'Validar'}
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
            </div>

            <div className={styles.methods} role="status">
              <strong>Pago con {payName}</strong>
              <p className={styles.methodHint} id="checkout-method-hint">
                {payHint}
              </p>
            </div>

            {error && (
              <div className={styles.errorBox} role="alert" aria-live="assertive">
                <p>{error}</p>
                <div className={styles.errorActions}>
                  {!holdExpired && holdIds.length > 0 ? (
                    <button type="submit" disabled={!canSubmit || loading}>
                      Reintentar pago
                    </button>
                  ) : null}
                  <Link href={recoverHref}>Volver a elegir boletos</Link>
                  <Link href="/cart">Volver al carrito</Link>
                </div>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className={styles.pay}
              disabled={!canSubmit}
              loading={loading}
              loadingLabel="Creando orden…"
            >
              {payLabel}
            </Button>

            <p className={styles.fine}>
              Al continuar aceptas los <Link href="/terminos">términos</Link> y el{' '}
              <Link href="/privacidad">aviso de privacidad</Link>. No guardamos los datos de tu tarjeta.
              {!storedUser
                ? ' Puedes pagar sin cuenta: tus boletos llegan a tu correo.'
                : ''}
            </p>
          </form>

          <aside className={styles.summaryCol} aria-label="Resumen del pedido">
            {cartItem ? (
              <div className={styles.lineItems}>
                <p className={styles.summaryKicker}>Tu pedido</p>
                <h2>{cartItem.eventTitle}</h2>
                {(cartItem.venueName || cartItem.startsAt) && (
                  <p className={styles.lineMeta}>
                    {cartItem.venueName}
                    {cartItem.venueCity ? ` · ${cartItem.venueCity}` : ''}
                    {cartItem.startsAt ? ` · ${dateTime(cartItem.startsAt)}` : ''}
                  </p>
                )}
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
                <p className={styles.summaryKicker}>Tu pedido</p>
                <h2>
                  {holdIds.length} boleto{holdIds.length === 1 ? '' : 's'}
                </h2>
                <p className={styles.lineMeta}>Boletos apartados para ti</p>
              </div>
            )}

            <div className={styles.summary} aria-live="polite">
              {pricingState === 'error' && (
                <p className={styles.summaryStatus}>
                  No pudimos cargar el desglose. El total final se confirma al crear la orden.
                </p>
              )}
              {pricingState === 'idle' && !pricing && (
                <p className={styles.summaryStatus}>El desglose aparecerá al cargar el carrito.</p>
              )}
              <PriceBreakdown
                pricing={pricing}
                currency={currency}
                loading={pricingState === 'loading'}
              />
            </div>

            <Link href="/cart" className={styles.backCart}>
              ← Volver al carrito
            </Link>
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
        <div className={styles.shell}>
          <SiteHeader theme="dark" />
          <main className={styles.page}>
            <p role="status">Cargando checkout…</p>
          </main>
        </div>
      }
    >
      <CheckoutForm />
    </Suspense>
  );
}
