'use client';

import { useEffect, useState } from 'react';
import { API_BASE, errorMessage } from '@/lib/api';
import { orderPathWithToken } from '@/lib/order-access';
import { fullDate, timeOfDay } from '@/lib/format';
import type { OrderQrCodes } from '@/lib/storefront-types';
import styles from './OrderQrCards.module.scss';

type LoadState = 'loading' | 'ready' | 'empty' | 'error';

function seatLabel(ticket: OrderQrCodes['tickets'][number]): string | null {
  const parts = [
    ticket.section,
    ticket.row ? `Fila ${ticket.row}` : null,
    ticket.seatNumber ? `Asiento ${ticket.seatNumber}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** Datos del evento para imprimirlos en cada pase (la API de QR solo trae el título). */
export type PassEvent = {
  title: string;
  startsAt?: string | null;
  venueName?: string | null;
  city?: string | null;
};

export function OrderQrCards({ publicId, event }: { publicId: string; event?: PassEvent }) {
  const [data, setData] = useState<OrderQrCodes | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!publicId) return;
    const controller = new AbortController();
    setState('loading');
    setError('');

    fetch(`${API_BASE}${orderPathWithToken(publicId, `/orders/${publicId}/qrcodes`)}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? 'Los QR aún no están disponibles para esta orden.'
              : 'No pudimos cargar los códigos QR.',
          );
        }
        return (await res.json()) as OrderQrCodes;
      })
      .then((payload) => {
        setData(payload);
        setState(payload.tickets.length > 0 ? 'ready' : 'empty');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(errorMessage(err, 'No pudimos cargar los códigos QR.'));
        setState('error');
      });

    return () => controller.abort();
  }, [publicId]);

  if (state === 'loading') {
    return (
      <section className={styles.section} aria-busy="true" aria-live="polite">
        <h2>Códigos QR de acceso</h2>
        <p className={styles.hint}>Cargando tus códigos seguros…</p>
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

  if (state === 'error') {
    return (
      <section className={styles.section} aria-live="polite">
        <h2>Códigos QR de acceso</h2>
        <p className={styles.error} role="alert">
          {error}
        </p>
        <p className={styles.hint}>
          Puedes descargar el PDF de la orden o volver a abrir esta página en unos segundos.
        </p>
      </section>
    );
  }

  if (state === 'empty' || !data?.tickets.length) {
    return (
      <section className={styles.section} aria-live="polite">
        <h2>Códigos QR de acceso</h2>
        <p className={styles.hint}>
          Aún no hay códigos QR asociados. Si acabas de pagar, espera unos segundos y recarga.
        </p>
      </section>
    );
  }

  const title = event?.title || data.eventTitle;
  const when = event?.startsAt ? `${fullDate(event.startsAt)} · ${timeOfDay(event.startsAt)}` : null;
  const where = [event?.venueName, event?.city].filter(Boolean).join(' · ');
  const total = data.tickets.length;

  return (
    <section className={styles.passes} aria-label="Tus pases de acceso">
      <div className={styles.passesHead}>
        <h2>Tus pases</h2>
        <p className={styles.hint}>
          Un QR por persona. En la puerta sube el brillo de tu pantalla.
        </p>
      </div>
      <ol className={styles.rail}>
        {data.tickets.map((ticket, i) => {
          const seat = seatLabel(ticket);
          const alt = seat
            ? `Código QR de acceso para boleto ${ticket.code}, ${seat}`
            : `Código QR de acceso para boleto ${ticket.code}`;
          return (
            <li key={ticket.id} className={styles.slot}>
              <article className={styles.pass}>
                <header className={styles.passTop}>
                  <p className={styles.passKicker}>
                    <span>Boleto {i + 1} de {total}</span>
                    <span className={styles.passValid}>Válido</span>
                  </p>
                  <h3 className={styles.passTitle}>{title}</h3>
                  {when && <p className={styles.passMeta}>{when}</p>}
                  {where && <p className={styles.passMeta}>{where}</p>}
                </header>
                <div className={styles.perf} aria-hidden="true" />
                <div className={styles.passBody}>
                  <div className={styles.qrPlate}>
                    {ticket.qrDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ticket.qrDataUrl}
                        alt={alt}
                        width={232}
                        height={232}
                        decoding="async"
                      />
                    ) : (
                      <div className={styles.missingQr} role="img" aria-label={alt}>
                        QR pendiente
                      </div>
                    )}
                  </div>
                  <dl className={styles.passFacts}>
                    <div>
                      <dt>Acceso</dt>
                      <dd>{seat || 'Entrada general'}</dd>
                    </div>
                    <div>
                      <dt>Código</dt>
                      <dd>
                        <code>{ticket.code}</code>
                      </dd>
                    </div>
                  </dl>
                </div>
              </article>
            </li>
          );
        })}
      </ol>
      <p className={styles.footnote}>
        Localizador <code>{data.publicId}</code>. Si el lector no toma el QR, el personal puede
        teclear el código del boleto.
      </p>
    </section>
  );
}
