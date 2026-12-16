'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useGoLive,
  useLaunchReport,
  useSetOfferQuantity,
  type GoLiveResult,
  type LaunchEvent,
  type LaunchOffer,
  type LaunchReport,
  type LaunchStep,
} from '@/lib/queries/launch';
import styles from './LaunchPanel.module.scss';

/**
 * Lanzamiento del cliente (Adam, 16-12-2026: «en proceso está demasiado ineficiente»). Un solo lugar dice qué está
 * listo y qué falta, y un botón hace lo que la plataforma puede hacer sola: emitir boletos, abrir la venta, publicar
 * la página y reabrir la tienda. Lo que necesita a una persona lleva su enlace directo.
 */

const STATE_LABEL: Record<LaunchStep['state'], string> = {
  done: 'Listo',
  auto: 'Se hace solo',
  todo: 'Falta',
  warn: 'Pendiente',
};

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const count = new Intl.NumberFormat('es-MX');
const when = new Intl.DateTimeFormat('es-MX', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Mexico_City',
});

function doneText(done: GoLiveResult['done']): string {
  const parts: string[] = [];
  if (done.eventsOpened) parts.push(`${done.eventsOpened} ${done.eventsOpened === 1 ? 'función abierta' : 'funciones abiertas'}`);
  if (done.ticketsIssued) parts.push(`${count.format(done.ticketsIssued)} boletos emitidos`);
  if (done.pagePublished) parts.push('página publicada');
  if (done.storefrontReopened) parts.push('tienda abierta otra vez');
  return parts.length ? `Listo: ${parts.join(', ')}.` : 'Todo estaba al día.';
}

function Ring({ percent, state }: { percent: number; state: LaunchReport['state'] }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className={styles.ring} data-state={state} role="img" aria-label={`Avance ${percent} por ciento`}>
      <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className={styles.ringTrack} />
        <circle
          cx="40"
          cy="40"
          r={r}
          className={styles.ringValue}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - percent / 100)}
          transform="rotate(-90 40 40)"
        />
      </svg>
      <b>{percent}%</b>
    </div>
  );
}

function StepItem({ step }: { step: LaunchStep }) {
  const body = (
    <>
      <span className={styles.mark} aria-hidden="true">
        {step.state === 'done' ? <ShellIcon name="check" size={14} /> : null}
      </span>
      <span className={styles.stepText}>
        <b>{step.title}</b>
        <small>{step.detail}</small>
      </span>
      <span className={styles.stepSide}>
        {step.action ? (
          <span className={styles.stepAction}>
            {step.action.label}
            <ShellIcon name="chevronRight" size={14} />
          </span>
        ) : (
          <span className={styles.stepState}>{STATE_LABEL[step.state]}</span>
        )}
      </span>
    </>
  );
  if (!step.action) {
    return (
      <li className={styles.step} data-state={step.state}>
        {body}
      </li>
    );
  }
  const href = step.action.href;
  // Los pasos de esta misma ficha bajan al bloque; los demás abren su pantalla.
  const hash = href.includes('#') ? `#${href.split('#')[1]}` : null;
  return (
    <li className={styles.step} data-state={step.state} data-link="true">
      {hash ? (
        <a href={hash} className={styles.stepLink}>
          {body}
        </a>
      ) : (
        <Link href={href} className={styles.stepLink}>
          {body}
        </Link>
      )}
    </li>
  );
}

function OfferRow({ orgId, offer, seated }: { orgId: string; offer: LaunchOffer; seated: boolean }) {
  const toast = useToast();
  const save = useSetOfferQuantity(orgId);
  const [value, setValue] = useState(String(offer.quantity));
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n) && n >= 0;
  const dirty = valid && n !== offer.quantity;

  const submit = async () => {
    if (!dirty || save.isPending) return;
    try {
      await save.mutateAsync({ offerId: offer.id, quantity: n });
      toast.success(`Cupo de ${offer.name}: ${count.format(n)}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el cupo.');
    }
  };

  return (
    <li className={styles.offer} data-empty={offer.quantity === 0}>
      <span className={styles.offerName}>
        <b>{offer.name}</b>
        <small>
          {offer.price > 0 ? money.format(offer.price) : 'Gratis'}
          {offer.sold > 0 ? ` · ${count.format(offer.sold)} vendidos` : ''}
        </small>
      </span>
      {seated ? (
        <span className={styles.offerFixed}>{count.format(offer.quantity)} por mapa</span>
      ) : (
        <form
          className={styles.offerForm}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label>
            <span>Cupo</span>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
              aria-label={`Cupo de ${offer.name}`}
              aria-invalid={!valid}
            />
          </label>
          <button type="submit" className={styles.offerSave} disabled={!dirty || save.isPending}>
            {save.isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      )}
    </li>
  );
}

function EventBlock({ orgId, event }: { orgId: string; event: LaunchEvent }) {
  return (
    <div className={styles.event}>
      <div className={styles.eventHead}>
        <span>
          <b>{event.title}</b>
          <small>{when.format(new Date(event.startsAt))}</small>
        </span>
        <span className={styles.eventChip} data-on={event.onSale}>
          {event.onSale ? 'En venta' : 'Sin abrir'}
        </span>
      </div>
      <ul className={styles.offers}>
        {event.offers.map((offer) => (
          <OfferRow key={`${offer.id}:${offer.quantity}`} orgId={orgId} offer={offer} seated={event.seated} />
        ))}
      </ul>
    </div>
  );
}

export function LaunchPanel({ orgId, saleHost }: { orgId: string; saleHost: string }) {
  const toast = useToast();
  const query = useLaunchReport(orgId);
  const goLive = useGoLive(orgId);
  const [confirming, setConfirming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const report = query.data;

  if (query.error && !report) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!report) {
    return <Skeleton shape="rect" height={260} />;
  }

  const run = async () => {
    try {
      const result = await goLive.mutateAsync();
      setConfirming(false);
      toast.success(doneText(result.done));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo poner a la venta.');
    }
  };

  const pending = report.steps.filter((s) => s.state !== 'done');
  const done = report.steps.filter((s) => s.state === 'done');
  const events = showAll ? report.events : report.events.slice(0, 3);
  const firstBlock = report.steps.find((s) => s.blocking && s.state === 'todo' && s.action);

  return (
    <section className={styles.launch} data-state={report.state} aria-labelledby="lanzamiento">
      <div className={styles.top}>
        <Ring percent={report.percent} state={report.state} />
        <div className={styles.topText}>
          <span className={styles.eyebrow}>Lanzamiento</span>
          <h2 id="lanzamiento">{report.headline}</h2>
          <p>
            {report.state === 'live'
              ? `${saleHost} está vendiendo.`
              : report.state === 'ready'
                ? 'Un clic y la plataforma hace el resto.'
                : 'Completa lo marcado en rojo; lo demás lo hace la plataforma.'}
          </p>
        </div>
        <div className={styles.topActions}>
          {report.state === 'ready' && !confirming ? (
            <button type="button" className={styles.go} onClick={() => setConfirming(true)}>
              {report.steps.find((s) => s.key === 'sale')?.state === 'done' ? 'Aplicar cambios' : 'Poner a la venta'}
            </button>
          ) : null}
          {report.state === 'blocked' && firstBlock?.action ? (
            firstBlock.action.href.includes('#') ? (
              <a className={styles.go} href={`#${firstBlock.action.href.split('#')[1]}`}>
                {firstBlock.action.label}
              </a>
            ) : (
              <Link className={styles.go} href={firstBlock.action.href}>
                {firstBlock.action.label}
              </Link>
            )
          ) : null}
          {report.state === 'live' ? (
            <a className={styles.go} href={`https://${saleHost}`} target="_blank" rel="noreferrer">
              Ver la tienda
              <ShellIcon name="external" size={16} />
            </a>
          ) : null}
        </div>
      </div>

      {confirming ? (
        <div className={styles.confirm} role="alertdialog" aria-labelledby="lanzamiento-confirmar">
          <b id="lanzamiento-confirmar">Esto es lo que va a pasar</b>
          <ul>
            {report.autoActions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          {report.warnings.length ? (
            <p className={styles.confirmWarn}>
              Sale con {report.warnings.length === 1 ? 'un pendiente' : `${report.warnings.length} pendientes`}:{' '}
              {report.warnings.map((w) => w.split(':')[0]).join(', ')}.
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <button type="button" className={styles.ghost} onClick={() => setConfirming(false)} disabled={goLive.isPending}>
              Cancelar
            </button>
            <button type="button" className={styles.go} onClick={() => void run()} disabled={goLive.isPending}>
              {goLive.isPending ? 'Poniendo a la venta…' : 'Confirmar'}
            </button>
          </div>
        </div>
      ) : null}

      <div className={styles.body}>
        <div className={styles.col}>
          <h3>{pending.length ? `Por resolver (${pending.length})` : 'Nada por resolver'}</h3>
          {pending.length ? (
            <ul className={styles.steps}>
              {pending.map((s) => (
                <StepItem key={s.key} step={s} />
              ))}
            </ul>
          ) : (
            <p className={styles.calm}>Marca, evento, boletos, página, dirección, cobro, equipo y modalidad están al día.</p>
          )}
          {done.length && pending.length ? (
            <details className={styles.doneBox}>
              <summary>
                {done.length} {done.length === 1 ? 'paso listo' : 'pasos listos'}
              </summary>
              <ul className={styles.steps}>
                {done.map((s) => (
                  <StepItem key={s.key} step={s} />
                ))}
              </ul>
            </details>
          ) : null}
        </div>

        <div className={styles.col} id="lanzamiento-boletos">
          <h3>Boletos por función</h3>
          {report.events.length ? (
            <>
              {events.map((e) => (
                <EventBlock key={e.id} orgId={orgId} event={e} />
              ))}
              {report.events.length > 3 ? (
                <button type="button" className={styles.more} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Ver menos' : `Ver las ${report.events.length} funciones`}
                </button>
              ) : null}
            </>
          ) : (
            <p className={styles.calm}>
              Aún no hay funciones por delante.{' '}
              <Link href={`/clients/${orgId}/evento`}>Dar de alta un evento</Link>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
