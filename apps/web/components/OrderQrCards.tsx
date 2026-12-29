'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '@/lib/api';
import { orderPathWithToken } from '@/lib/order-access';
import { fechaDelEvento } from '@/lib/format';
import {
  dynamicQrPayload,
  readCachedPasses,
  rotationWindow,
  writeCachedPasses,
  type OrderPasses,
} from '@/lib/dynamic-qr';
import { guardarPaseSinSenal } from '@/lib/pase-sin-senal';
import styles from './OrderQrCards.module.scss';

type LoadState = 'loading' | 'ready' | 'empty' | 'error';
type Pass = OrderPasses['passes'][number];

function seatLabel(p: Pick<Pass, 'section' | 'row' | 'seatNumber'>): string | null {
  const parts = [
    p.section,
    p.row ? `Fila ${p.row}` : null,
    p.seatNumber ? `Asiento ${p.seatNumber}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** Datos del evento para imprimirlos en cada pase. */
export type PassEvent = {
  title: string;
  startsAt?: string | null;
  endsAt?: string | null;
  venueName?: string | null;
  city?: string | null;
};

/** Lo que se guarda en el teléfono; con el evento, para que el pase salga completo aunque la orden no cargue. */
type Stored = OrderPasses & { offsetMs?: number; event?: PassEvent };

/** Sin red o con el servidor caído se vuelve a pedir solo: en la puerta nadie recarga a mano. */
const REINTENTO_MS = 10_000;

/**
 * Pases de acceso con QR dinámico (Adam, 19-12-2026). El QR cambia cada `rotationSeconds` y se dibuja aquí con
 * WebCrypto a partir de la llave de cada boleto: una captura de pantalla deja de valer en segundos. La respuesta se
 * guarda en el teléfono para que abra sin señal en la puerta. La hora en vivo y la barra que corre muestran que no
 * es una foto.
 */
export function OrderQrCards({
  publicId,
  event: eventoDeLaOrden,
  received,
}: {
  publicId: string;
  event?: PassEvent;
  /** Boletos que otra persona transfirió: ya vienen con su llave, sin orden que consultar ni enseñar. */
  received?: OrderPasses;
}) {
  const [data, setData] = useState<Stored | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [offline, setOffline] = useState(false);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [qrFailed, setQrFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const lastWindow = useRef<number | null>(null);
  const [intento, setIntento] = useState(0);
  const [fallas, setFallas] = useState(0);
  const eventoRef = useRef(eventoDeLaOrden);
  eventoRef.current = eventoDeLaOrden;
  const event = eventoDeLaOrden ?? data?.event;

  // Carga: primero la copia del teléfono (abre sin señal), luego la API.
  useEffect(() => {
    if (received) {
      lastWindow.current = null;
      setData({ ...received, offsetMs: received.serverTime - Date.now() });
      setState(received.passes.length ? 'ready' : 'empty');
      return;
    }
    if (!publicId) return;
    const cached = readCachedPasses(publicId) as Stored | null;
    if (cached?.passes?.length) {
      setData(cached);
      setState('ready');
    }
    const controller = new AbortController();
    api<OrderPasses>(orderPathWithToken(publicId, `/orders/${publicId}/passes`), { signal: controller.signal, espera: 30_000 })
      .then((payload) => {
        const stored: Stored = {
          ...payload,
          offsetMs: payload.serverTime - Date.now(),
          event: eventoRef.current ?? cached?.event,
        };
        writeCachedPasses(publicId, stored);
        lastWindow.current = null;
        setData(stored);
        setOffline(false);
        setState(payload.passes.length ? 'ready' : 'empty');
        // Solo con la orden completa en pantalla: la página de «no pudimos abrir tu compra» no se guarda.
        if (payload.passes.length && eventoRef.current) {
          void guardarPaseSinSenal(publicId, payload.passes.map((p) => `${p.ticketId}:${p.status}`).join(','));
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (cached?.passes?.length) setOffline(true);
        else setState('error');
        setFallas((n) => n + 1);
      });
    return () => controller.abort();
  }, [publicId, received, intento]);

  const sinRespuesta = offline || state === 'error';
  useEffect(() => {
    if (!sinRespuesta) return;
    const otraVez = () => setIntento((n) => n + 1);
    // Diez segundos después de cada falla, no cada diez segundos: con mala señal cada intento cortaba al anterior a
    // medio camino y los pases no llegaban nunca.
    const id = window.setTimeout(otraVez, REINTENTO_MS);
    window.addEventListener('online', otraVez);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('online', otraVez);
    };
  }, [sinRespuesta, fallas]);

  // Reloj: cada segundo; el QR se redibuja solo cuando cambia la ventana.
  useEffect(() => {
    if (!data) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [data]);

  const rotation = data?.rotationSeconds || 15;
  const serverNow = now + (data?.offsetMs ?? 0);
  const win = rotationWindow(serverNow, rotation);

  useEffect(() => {
    if (!data?.passes.length || lastWindow.current === win) return;
    lastWindow.current = win;
    let cancelled = false;
    void Promise.all(
      data.passes.map(async (p) => {
        const text = await dynamicQrPayload(p, win);
        const url = await QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: 464 });
        return [p.ticketId, url] as const;
      }),
    )
      .then((entries) => {
        if (cancelled) return;
        setQrs(Object.fromEntries(entries));
        setQrFailed(false);
      })
      .catch(() => {
        // Sin WebCrypto (navegador muy viejo): se dice qué hacer en lugar de un cuadro vacío.
        if (!cancelled) setQrFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [data, win]);

  if (state === 'loading') {
    return (
      <section className={styles.passes} aria-busy="true" aria-live="polite">
        <div className={styles.passesHead}>
          <h2>Tus pases</h2>
          <p className={styles.hint}>Preparando tus códigos…</p>
        </div>
        <ul className={styles.grid} aria-hidden="true">
          {[0, 1].map((i) => (
            <li key={i}>
              <div className={styles.skeleton} />
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (state === 'error' || state === 'empty' || !data?.passes.length) {
    return (
      <section className={styles.passes} aria-live="polite">
        <div className={styles.passesHead}>
          <h2>Tus pases</h2>
          <p className={styles.error} role="alert">
            {state === 'empty'
              ? 'No hay pases en esta orden. Si los transferiste, ya los tiene la otra persona. Si acabas de pagar, espera unos segundos y recarga.'
              : 'No pudimos cargar tus pases. Revisa tu conexión: lo intentamos de nuevo cada pocos segundos.'}
          </p>
        </div>
      </section>
    );
  }

  const title = event?.title || data.eventTitle || 'Tu evento';
  const startsAt = event?.startsAt ?? data.startsAt ?? null;
  const when = startsAt ? fechaDelEvento(startsAt, event?.endsAt) : null;
  const where = [event?.venueName, event?.city].filter(Boolean).join(' · ');
  const total = data.passes.length;
  const msIntoWindow = serverNow % (rotation * 1000);
  const left = Math.max(1, Math.ceil((rotation * 1000 - msIntoWindow) / 1000));
  const clock = new Date(serverNow).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return (
    <section className={styles.passes} aria-label="Tus pases de acceso">
      <div className={styles.passesHead}>
        <h2>{received ? 'Te transfirieron' : 'Tus pases'}</h2>
        <p className={styles.hint}>
          Un QR por persona. El código cambia cada {rotation} segundos: una captura de pantalla no sirve en la
          puerta.{' '}
          {received
            ? 'Para abrirlo sin señal, entra con esta cuenta en la app.'
            : 'Ábrelo antes de llegar; queda guardado en tu teléfono y funciona sin señal.'}
        </p>
        {offline ? (
          <p className={styles.offline} role="status">
            No pudimos actualizar tus pases. Estos son los guardados en tu teléfono y sirven para entrar.
          </p>
        ) : null}
      </div>
      <ol className={styles.rail} data-scroll-x tabIndex={0} aria-label={`${total === 1 ? 'Tu pase' : `Tus ${total} pases`}`}>
        {data.passes.map((pass, i) => {
          const seat = seatLabel(pass);
          const used = pass.status === 'USED';
          const qr = qrs[pass.ticketId];
          const alt = `Código QR dinámico del boleto ${i + 1} de ${total}${seat ? `, ${seat}` : ''}`;
          return (
            <li key={pass.ticketId} className={styles.slot}>
              <article className={styles.pass} data-used={used ? 'true' : undefined}>
                <header className={styles.passTop}>
                  <p className={styles.passKicker}>
                    <span>
                      Boleto {i + 1} de {total}
                    </span>
                    <span className={used ? styles.passUsed : styles.passValid}>{used ? 'Usado' : 'Válido'}</span>
                  </p>
                  <h3 className={styles.passTitle}>{title}</h3>
                  {when && <p className={styles.passMeta}>{when}</p>}
                  {where && (
                    <p className={styles.passMeta}>
                      {event?.venueName ?? event?.city}
                      {event?.venueName && event.city ? <span className={styles.passCity}> · {event.city}</span> : null}
                    </p>
                  )}
                </header>
                <div className={styles.perf} aria-hidden="true" />
                <div className={styles.passBody}>
                  <div className={styles.qrPlate}>
                    {qr ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={qr} alt={alt} width={232} height={232} />
                    ) : (
                      <div className={styles.missingQr} role="img" aria-label={alt}>
                        {qrFailed ? 'Tu navegador no puede mostrar el QR. Ábrelo en Chrome o Safari.' : 'Preparando tu QR…'}
                      </div>
                    )}
                    {/* Brillo que cruza el código: en vivo, no una foto. */}
                    <span className={styles.qrSheen} aria-hidden="true" />
                  </div>
                  <div className={styles.liveRow} aria-live="off">
                    <span className={styles.liveDot} aria-hidden="true" />
                    <span className={styles.liveClock}>{clock}</span>
                    <span className={styles.liveLeft}>cambia en {left} s</span>
                  </div>
                  <div className={styles.liveBar} aria-hidden="true">
                    <span style={{ width: `${(msIntoWindow / (rotation * 1000)) * 100}%` }} />
                  </div>
                  <dl className={styles.passFacts}>
                    <div>
                      <dt>Acceso</dt>
                      <dd>{seat || 'Entrada general'}</dd>
                    </div>
                    {received ? null : (
                      <div>
                        <dt>Orden</dt>
                        <dd>
                          <code>{data.publicId.slice(0, 8).toUpperCase()}</code>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
