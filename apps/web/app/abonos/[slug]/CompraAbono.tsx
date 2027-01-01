'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input } from '@boletera/ui';
import { SugerenciaCorreo } from '@/components/SugerenciaCorreo';
import { PriceBreakdown } from '@/components/storefront/PriceBreakdown';
import { ApiError, api, compraPendiente, isPriceChanged } from '@/lib/api';
import type { Abono } from '@/lib/abonos';
import { configPagoLista, pideConfigPago } from '@/lib/apartar';
import { getStoredUser } from '@/lib/auth';
import {
  buildIdempotencySeed,
  newIdempotencyKey,
  paymentErrorMessage,
  validateCheckoutForm,
  type CheckoutFormErrors,
} from '@/lib/checkout-guards';
import { compradorGuardado, guardaComprador, guardaIntento, intentoGuardado } from '@/lib/compra-en-curso';
import { fechaDelEvento, moneyExact } from '@/lib/format';
import { rememberOrderToken, withOrderToken } from '@/lib/order-access';
import { origenGuardado } from '@/lib/origen';
import { recordarPago } from '@/lib/pago-pendiente';
import { llaveDeCuenta } from '@/lib/sesion';
import { isMercadoPagoOnlineReady, type GatewayConfig, type PaymentAction } from '@/lib/storefront-types';
import checkout from '../../checkout/checkout.module.scss';
import styles from '../abonos.module.scss';

type Orden = { publicId: string; capabilityToken?: string; paymentAction?: PaymentAction | null };

const SIN_PASARELA: GatewayConfig = {
  gateway: 'UNKNOWN',
  settlement: '',
  demo: false,
  buyerNote: 'No pudimos comprobar el pago en línea. Revisa tu conexión: lo intentamos de nuevo cada pocos segundos.',
};

/** Compra de un abono: los boletos se apartan al tocar «Pagar», así que aquí no corre ningún reloj. */
export function CompraAbono({ abono }: { abono: Abono }) {
  const router = useRouter();
  const [cantidad, setCantidad] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errores, setErrores] = useState<CheckoutFormErrors>({});
  const [error, setError] = useState('');
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [pasarela, setPasarela] = useState<GatewayConfig | null>(configPagoLista);
  const [ronda, setRonda] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const ocupado = useRef(false);

  useEffect(() => {
    const antes = compradorGuardado();
    const user = getStoredUser();
    setName(antes?.name || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim());
    setEmail(antes?.email || (user?.email ?? ''));
    // «Atrás» desde el banco devuelve la página congelada, con el botón ocupado.
    const alVolver = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      ocupado.current = false;
      setEnviando(false);
    };
    window.addEventListener('pageshow', alVolver);
    return () => window.removeEventListener('pageshow', alVolver);
  }, []);

  useEffect(() => {
    let vivo = true;
    let reloj = 0;
    pideConfigPago()
      .then((cfg) => vivo && setPasarela(cfg))
      .catch(() => {
        if (!vivo) return;
        setPasarela(SIN_PASARELA);
        reloj = window.setTimeout(() => setRonda((n) => n + 1), 5000);
      });
    return () => {
      vivo = false;
      window.clearTimeout(reloj);
    };
  }, [ronda]);

  const lista = isMercadoPagoOnlineReady(pasarela);
  const comprobando = pasarela === null || pasarela.gateway === 'UNKNOWN';
  const total = Math.round(abono.total * cantidad * 100) / 100;
  const fees = Math.round(abono.fees * cantidad * 100) / 100;
  const ahorro = abono.regularTotal == null ? 0 : Math.round((abono.regularTotal - abono.total) * 100) / 100;

  function llaveDelIntento(): string {
    const seed = buildIdempotencySeed({ eventId: `abono:${abono.id}:${cantidad}`, holdIds: [], email });
    const antes = intentoGuardado();
    if (antes?.seed === seed) return antes.key;
    const nuevo = { seed, key: newIdempotencyKey() };
    guardaIntento(nuevo);
    return nuevo.key;
  }

  async function pagar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado.current) return;
    // El abono no llega con un apartado hecho: aquí solo se revisan nombre y correo.
    const { name: malNombre, email: malCorreo } = validateCheckoutForm({ name, email, holdIds: [], holdExpired: false });
    setErrores({ name: malNombre, email: malCorreo });
    if (malNombre || malCorreo) {
      document.getElementById(malNombre ? 'abono-nombre' : 'abono-correo')?.focus();
      return;
    }

    ocupado.current = true;
    setEnviando(true);
    setError('');
    setPendiente(null);
    guardaComprador({ name, email });
    try {
      const source = origenGuardado();
      const orden = await api<Orden>(`/season/online/${abono.slug}/checkout`, {
        method: 'POST',
        // Aparta los boletos de cada fecha y abre el cobro con el banco.
        espera: 60_000,
        headers: { 'Idempotency-Key': llaveDelIntento(), ...(await llaveDeCuenta()) },
        body: JSON.stringify({
          buyerName: name.trim(),
          buyerEmail: email.trim().toLowerCase(),
          quantity: cantidad,
          expectedTotal: total,
          ...(source ? { source } : {}),
        }),
      });
      // Antes de salir al banco: al volver, la orden se lee con esta llave.
      rememberOrderToken(orden.publicId, orden.capabilityToken);
      recordarPago(orden.publicId, abono.events[0]!.id, []);
      const liga = orden.paymentAction?.redirectUrl;
      if (liga) window.location.href = liga;
      else router.push(withOrderToken(`/orders/${orden.publicId}${orden.paymentAction ? '/pago' : ''}`, orden.capabilityToken));
      // El botón sigue ocupado camino al banco: si revivía, se podía pagar dos veces.
      return;
    } catch (cause) {
      const otra = compraPendiente(cause);
      if (otra) {
        rememberOrderToken(otra.publicId, otra.capabilityToken);
        setPendiente(withOrderToken(`/orders/${otra.publicId}`, otra.capabilityToken));
      }
      if (cause instanceof ApiError && !cause.isRetryable) guardaIntento(null);
      if (isPriceChanged(cause)) router.refresh();
      setError(otra || isPriceChanged(cause) ? (cause as Error).message : paymentErrorMessage(cause));
    }
    ocupado.current = false;
    setEnviando(false);
  }

  return (
    <div className={checkout.layout}>
      <form className={checkout.formCol} aria-label="Datos de pago" onSubmit={pagar} noValidate>
        {ahorro > 0 ? (
          <p className={styles.ahorro}>
            Por separado cuestan {moneyExact(abono.regularTotal, abono.currency)}. Con el abono ahorras{' '}
            <strong>{moneyExact(ahorro, abono.currency)}</strong> por persona.
          </p>
        ) : null}
        {pasarela?.demo ? (
          <p className={`${checkout.banorteNote} ${checkout.banorteDemo}`} role="status">
            Tienda en modo de prueba: no se cobra nada.
          </p>
        ) : null}

        <div className={styles.cantidad} role="group" aria-label="Cuántos abonos">
          <span>¿Para cuántas personas?</span>
          <div>
            <button type="button" aria-label="Quitar uno" disabled={enviando || cantidad <= 1} onClick={() => setCantidad((n) => n - 1)}>
              −
            </button>
            <output aria-live="polite">{cantidad}</output>
            <button
              type="button"
              aria-label="Agregar uno"
              disabled={enviando || cantidad >= abono.maxQuantity}
              onClick={() => setCantidad((n) => n + 1)}
            >
              +
            </button>
          </div>
        </div>

        <div className={`${checkout.fieldGrid} ${styles.campos}`}>
          <Input
            id="abono-nombre"
            label="Nombre completo"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrores((antes) => ({ ...antes, name: undefined }));
            }}
            required
            requiredMark
            error={errores.name}
            disabled={enviando}
          />
          <div>
            <Input
              id="abono-correo"
              label="Correo"
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrores((antes) => ({ ...antes, email: undefined }));
              }}
              required
              requiredMark
              error={errores.email}
              hint="Aquí te llegan los boletos. No necesitas cuenta."
              disabled={enviando}
            />
            <SugerenciaCorreo correo={email} onCorregir={setEmail} />
          </div>
        </div>

        {error || (pasarela && !lista) ? (
          <div className={checkout.errorBox} role="alert">
            <p>{error || (pasarela?.buyerNote ?? 'El pago en línea aún no está disponible. Vuelve más tarde.')}</p>
            {pendiente ? (
              <div className={checkout.errorActions}>
                <Link href={pendiente}>Terminar mi pago</Link>
              </div>
            ) : null}
          </div>
        ) : null}

        <Button type="submit" size="lg" className={checkout.pay} disabled={!lista || enviando} loading={enviando} loadingLabel="Un momento…">
          {lista
            ? `${pasarela?.demo ? 'Hacer pago de prueba' : 'Pagar'} ${moneyExact(total, abono.currency)}`
            : comprobando
              ? 'Comprobando pago…'
              : 'Pago en línea no disponible'}
        </Button>
        <p className={`${checkout.fine} ${styles.legales}`}>
          {lista && !pasarela?.demo
            ? `El pago se hace en la página segura de ${pasarela?.gatewayName || 'nuestro proveedor de pagos'}. `
            : ''}
          Al continuar aceptas los <Link href="/terminos">términos</Link> y el <Link href="/privacidad">aviso de privacidad</Link>.
        </p>
      </form>

      <aside className={checkout.summaryCol} aria-label="Resumen del pedido">
        <div className={checkout.lineItems}>
          <h2>Un boleto por persona para cada fecha</h2>
          <ul className={styles.fechas}>
            {abono.events.map((ev) => (
              <li key={ev.id}>
                <strong>{ev.title}</strong>
                {fechaDelEvento(ev.startsAt, ev.endsAt, 'corta')}
                <br />
                {[ev.venue?.name, ev.ticket].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        </div>
        <div className={checkout.summary}>
          <PriceBreakdown
            currency={abono.currency}
            pricing={{
              subtotal: String(Math.round((total - fees) * 100) / 100),
              fees: String(fees),
              taxes: '0',
              discount: '0',
              total: String(total),
            }}
          />
        </div>
      </aside>
    </div>
  );
}
