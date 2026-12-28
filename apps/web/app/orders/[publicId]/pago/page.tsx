'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { API_BASE, errorMessage } from '@/lib/api';
import { orderPathWithToken } from '@/lib/order-access';
import { moneyExact, paymentMethodLabel } from '@/lib/format';
import { SiteHeader } from '@/components/SiteHeader';
import { SimulateDemoPaymentButton } from '@/components/SimulateDemoPaymentButton';
import { PurchaseSteps } from '@/components/storefront/PurchaseSteps';
import { TICKETS_HREF } from '@/lib/purchase-routes';
import styles from '../order.module.scss';

type OrderMeta = {
  id?: string;
  status?: string;
  totalAmount?: string;
  currency?: string;
  paymentMethod?: string | null;
  event?: { slug?: string; title?: string } | null;
  pendingPayment?: {
    reference?: string | null;
    metadata?: {
      clabe?: string;
      concept?: string;
      reference?: string;
      demo?: boolean;
    } | null;
  } | null;
};

type PollState = 'idle' | 'polling' | 'confirmed' | 'error';

function copyText(value: string) {
  if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
  void navigator.clipboard.writeText(value).catch(() => undefined);
}

function PagoContent() {
  const { publicId } = useParams<{ publicId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const result = search.get('result');
  const method = (search.get('method') ?? 'CARD').toUpperCase();
  const ref = search.get('ref') ?? '';
  const clabeParam = search.get('clabe') ?? '';
  const conceptParam = search.get('concept') ?? '';
  const demo = search.get('demo') === '1';
  const [confirming, setConfirming] = useState(false);
  const [pollState, setPollState] = useState<PollState>('idle');
  const [error, setError] = useState('');
  const [gatewayDemo, setGatewayDemo] = useState(demo);
  const [orderMeta, setOrderMeta] = useState<OrderMeta | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [lento, setLento] = useState(false);
  const confirmInFlight = useRef(false);
  const [confirmNonce, setConfirmNonce] = useState(0);

  const loadOrder = useCallback(
    async (signal?: AbortSignal) => {
      if (!publicId) return null;
      const res = await fetch(`${API_BASE}${orderPathWithToken(publicId, `/orders/${publicId}`)}`, {
        cache: 'no-store',
        signal,
      });
      if (!res.ok) throw new Error('Orden no encontrada');
      const data = (await res.json()) as OrderMeta;
      setOrderMeta(data);
      return data;
    },
    [publicId],
  );

  const confirmDemoPayment = useCallback(async () => {
    if (!publicId || confirmInFlight.current) return;
    confirmInFlight.current = true;
    setConfirming(true);
    setPollState('polling');
    setError('');
    try {
      const order = await loadOrder();
      if (!order) throw new Error('Orden no encontrada');

      if (order.status === 'COMPLETED') {
        setPollState('confirmed');
        router.replace(orderPathWithToken(publicId, `/orders/${publicId}`));
        return;
      }

      const res = await fetch(`${API_BASE}/payments/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `mp-demo-${publicId}`,
        },
        body: JSON.stringify({
          orderId: order.id,
          externalId: `banorte_demo_${publicId}`,
        }),
      });
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => null);
        const message =
          typeof body === 'object' &&
          body !== null &&
          'message' in body &&
          typeof body.message === 'string'
            ? body.message
            : 'No se pudo confirmar el pago de prueba';
        throw new Error(message);
      }

      setPollState('confirmed');
      router.replace(orderPathWithToken(publicId, `/orders/${publicId}`));
    } catch (e) {
      setPollState('error');
      setError(errorMessage(e, 'No pudimos confirmar el pago'));
    } finally {
      confirmInFlight.current = false;
      setConfirming(false);
    }
  }, [loadOrder, publicId, router]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/payments/config`, { signal: controller.signal, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { demo?: boolean } | null) => {
        if (cfg?.demo) setGatewayDemo(true);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!publicId) return;
    const controller = new AbortController();
    loadOrder(controller.signal)
      .then((order) => {
        if (order?.status === 'COMPLETED') {
          setPollState('confirmed');
          router.replace(orderPathWithToken(publicId, `/orders/${publicId}`));
        }
      })
      .catch(() => {
        setError('No pudimos cargar la orden. Revisa el enlace o intenta más tarde.');
        setPollState('error');
      });
    return () => controller.abort();
  }, [publicId, loadOrder, router]);

  useEffect(() => {
    if (result !== 'ok' || !publicId) return;

    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;

    if (demo || gatewayDemo) {
      void confirmDemoPayment().then(() => {
        if (cancelled) return;
      });
      return () => {
        cancelled = true;
      };
    }

    setConfirming(true);
    setPollState('polling');
    setError('');
    const reloj = window.setTimeout(() => setLento(true), 60_000);
    poll = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/orders/${publicId}/status`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { status?: string };
        if (data.status === 'COMPLETED') {
          setPollState('confirmed');
          setConfirming(false);
        }
        // Vencida o rechazada: la página de la orden dice qué pasó, aquí se quedaba esperando para siempre.
        if (data.status && data.status !== 'PENDING') {
          router.replace(orderPathWithToken(publicId, `/orders/${publicId}`));
        }
      } catch {
        /* keep polling */
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(reloj);
      if (poll) clearInterval(poll);
    };
  }, [result, publicId, demo, gatewayDemo, router, confirmDemoPayment, confirmNonce]);

  useEffect(() => {
    if ((method !== 'SPEI' && method !== 'OXXO') || !publicId) return;
    if (result === 'cancel') return;
    setPollState('polling');
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/orders/${publicId}/status`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { status?: string };
        if (data.status === 'COMPLETED') {
          setPollState('confirmed');
          router.replace(orderPathWithToken(publicId, `/orders/${publicId}`));
        }
      } catch {
        /* keep polling */
      }
    }, 5000);
    return () => clearInterval(poll);
  }, [method, publicId, router, result]);

  const meta = orderMeta?.pendingPayment?.metadata;
  const clabe = clabeParam || meta?.clabe || '';
  const concept = conceptParam || meta?.concept || meta?.reference || ref;
  const reference = ref || meta?.reference || orderMeta?.pendingPayment?.reference || publicId;
  const isDemoFlow = demo || gatewayDemo || meta?.demo === true;
  const completed = orderMeta?.status === 'COMPLETED';
  const amountLabel =
    orderMeta?.totalAmount != null
      ? moneyExact(orderMeta.totalAmount, orderMeta.currency || 'MXN')
      : null;
  const orderHref = orderPathWithToken(publicId, `/orders/${publicId}`);
  const folio = (publicId ?? '').slice(0, 8).toUpperCase();

  function handleCopy(label: string, value: string) {
    copyText(value);
    setCopied(label);
    window.setTimeout(() => setCopied((current) => (current === label ? null : current)), 1800);
  }

  function retryConfirm() {
    if (confirmInFlight.current) return;
    setError('');
    setPollState('idle');
    if (isDemoFlow) {
      void confirmDemoPayment();
    } else {
      setConfirmNonce((n) => n + 1);
    }
  }

  const sub = [`Orden ${folio}`, orderMeta?.event?.title, amountLabel].filter(Boolean).join(' · ');
  const help = (
    <p className={styles.mutedBlock}>
      ¿Algo no cuadra? Revisa <Link href="/ayuda">Ayuda</Link> y ten a la mano tu número de orden.
    </p>
  );

  if (result === 'cancel') {
    return (
      <PagoShell kicker="Pago cancelado" title="No se hizo ningún cobro" sub={sub}>
        <p className={styles.nextStep} role="status">
          Puedes volver a intentarlo mientras tu apartado siga vigente. Si ya venció, elige tus boletos de nuevo.
        </p>
        <div className={styles.actions}>
          <Link href={orderHref} className={styles.link}>
            Intentar el pago de nuevo
          </Link>
          <Link href={TICKETS_HREF} className={styles.ghost}>
            Elegir otros boletos
          </Link>
        </div>
        {help}
      </PagoShell>
    );
  }

  if (method === 'SPEI' || method === 'OXXO') {
    const oxxo = method === 'OXXO';
    const code = oxxo ? reference : concept || reference;
    return (
      <PagoShell
        kicker={`Pago pendiente · ${paymentMethodLabel(method)}`}
        title={oxxo ? 'Paga en cualquier OXXO' : 'Haz tu transferencia'}
        sub={sub}
      >
        {isDemoFlow && (
          <p className={styles.pendingBanner} role="status">
            Compra de prueba: no transfieras dinero real.
          </p>
        )}
        <section className={styles.instructions} aria-label="Datos para pagar">
          <dl className={styles.payData}>
            {amountLabel && (
              <div>
                <dt>Monto exacto</dt>
                <dd>{amountLabel}</dd>
              </div>
            )}
            {!oxxo && clabe && (
              <div>
                <dt>CLABE</dt>
                <dd>
                  <code>{clabe}</code>
                  <button type="button" className={styles.copyBtn} onClick={() => handleCopy('clabe', clabe)}>
                    {copied === 'clabe' ? 'Copiada' : 'Copiar'}
                  </button>
                </dd>
              </div>
            )}
            <div>
              <dt>{oxxo ? 'Referencia' : 'Concepto de la transferencia'}</dt>
              <dd>
                <code>{code}</code>
                <button type="button" className={styles.copyBtn} onClick={() => handleCopy('ref', code)}>
                  {copied === 'ref' ? 'Copiada' : 'Copiar'}
                </button>
              </dd>
            </div>
          </dl>
        </section>
        <p className={styles.nextStep} aria-live="polite">
          {pollState === 'confirmed'
            ? 'Pago recibido. Te llevamos a tus boletos…'
            : 'En cuanto llegue tu pago, tus boletos aparecen aquí y te los mandamos por correo. Puedes cerrar esta página.'}
        </p>
        {isDemoFlow && publicId ? (
          <SimulateDemoPaymentButton orderId={orderMeta?.id} publicId={publicId} />
        ) : null}
        {error && (
          <div className={styles.errorBox} role="alert">
            <p>{error}</p>
            <button
              type="button"
              className={styles.ghost}
              onClick={() => {
                setError('');
                void loadOrder().catch(() => setError('No pudimos cargar la orden. Intenta de nuevo.'));
              }}
            >
              Intentar de nuevo
            </button>
          </div>
        )}
        {help}
      </PagoShell>
    );
  }

  const failedToConfirm = pollState === 'error' || Boolean(error);
  const waiting = result === 'ok' && !failedToConfirm && (confirming || pollState === 'polling');
  const done = completed || pollState === 'confirmed';

  if (failedToConfirm) {
    return (
      <PagoShell kicker="Pago sin confirmar" title="Todavía no vemos tu pago" sub={sub}>
        <div className={styles.errorBox} role="alert">
          <p>{error || 'El banco no respondió a tiempo.'}</p>
          <p>Si ya te cobraron, no pagues otra vez: revisa de nuevo en un momento.</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.link} onClick={retryConfirm}>
            Revisar de nuevo
          </button>
          <Link href={orderHref} className={styles.ghost}>
            Ver mi orden
          </Link>
        </div>
        {help}
      </PagoShell>
    );
  }

  if (waiting || done) {
    return (
      <PagoShell
        kicker={isDemoFlow ? 'Compra de prueba' : 'Un momento'}
        title={done ? 'Pago recibido' : 'Estamos confirmando tu pago'}
        sub={sub}
      >
        <p className={styles.nextStep} role="status" aria-live="polite">
          {done
            ? 'Te llevamos a tus boletos…'
            : lento
              ? 'Está tardando más de lo normal. No pagues otra vez: en cuanto el banco confirme, te mandamos tus boletos por correo. Puedes cerrar esta página.'
              : 'Tarda unos segundos. No cierres esta página; en cuanto quede, te mostramos tus boletos.'}
        </p>
      </PagoShell>
    );
  }

  return (
    <PagoShell kicker="Pago pendiente" title="Te falta terminar el pago" sub={sub}>
      <p className={styles.nextStep} role="status">
        Tu orden sigue guardada. Continúa donde te quedaste: no se cobra dos veces por la misma compra.
      </p>
      <div className={styles.actions}>
        <Link href={orderHref} className={styles.link}>
          Continuar con el pago
        </Link>
        <Link href={TICKETS_HREF} className={styles.ghost}>
          Elegir otros boletos
        </Link>
      </div>
      {help}
    </PagoShell>
  );
}

/** Marco único de la pantalla de pago: pasos, título y una sola explicación de qué sigue. */
function PagoShell({
  kicker,
  title,
  sub,
  children,
}: {
  kicker: string;
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <PurchaseSteps current="pay" />
        <header className={styles.hero}>
          <p className={styles.pending}>{kicker}</p>
          <h1>{title}</h1>
          {sub ? <p className={styles.sub}>{sub}</p> : null}
        </header>
        {children}
      </main>
    </div>
  );
}

export default function PagoPage() {
  return (
    <Suspense fallback={<PagoShell kicker="Un momento" title="Cargando tu pago" />}>
      <PagoContent />
    </Suspense>
  );
}
