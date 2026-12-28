'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { useSaleStatusText } from '@/lib/use-sale-state';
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

/** Cuenta pasos y no porcentaje: «33%» junto a «listo» parecía una contradicción. */
function Ring({ done, total, state }: { done: number; total: number; state: LaunchReport['state'] }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className={styles.ring} data-state={state} role="img" aria-label={`${done} de ${total} pasos listos`}>
      <svg viewBox="0 0 80 80" width="56" height="56" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className={styles.ringTrack} />
        <circle
          cx="40"
          cy="40"
          r={r}
          className={styles.ringValue}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (total > 0 ? done / total : 0))}
          transform="rotate(-90 40 40)"
        />
      </svg>
      <b>
        {done}/{total}
      </b>
    </div>
  );
}

function StepItem({ step }: { step: LaunchStep }) {
  const body = (
    <>
      <span className={styles.mark} aria-hidden="true">
        {step.state === 'done' ? (
          <ShellIcon name="check" size={14} />
        ) : step.state === 'auto' ? (
          <svg viewBox="0 0 12 12" width="10" height="10">
            <path d="M3 1.5v9l7.5-4.5z" fill="currentColor" />
          </svg>
        ) : (
          <b>!</b>
        )}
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

/** Un cupo mucho mayor que el anterior casi siempre es un cero de más: se pregunta antes de guardar. */
function looksLikeTypo(next: number, prev: number): boolean {
  return next >= 20_000 || (prev > 0 && next >= prev * 10);
}

function OfferRow({
  orgId,
  offer,
  seated,
  onDirty,
}: {
  orgId: string;
  offer: LaunchOffer;
  seated: boolean;
  onDirty: (offerId: string, dirty: boolean) => void;
}) {
  const toast = useToast();
  const save = useSetOfferQuantity(orgId);
  const [value, setValue] = useState(String(offer.quantity));
  const [sure, setSure] = useState(false);
  const [undo, setUndo] = useState<number | null>(null);
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n) && n >= 0;
  const dirty = value.trim() === '' || n !== offer.quantity;
  const below = valid && n < offer.sold;
  const risky = valid && dirty && !below && looksLikeTypo(n, offer.quantity);

  // El valor guardado manda cuando llega del servidor y la persona no está escribiendo.
  const lastSaved = useRef(offer.quantity);
  useEffect(() => {
    if (lastSaved.current !== offer.quantity) {
      lastSaved.current = offer.quantity;
      setValue(String(offer.quantity));
      setSure(false);
    }
  }, [offer.quantity]);

  useEffect(() => {
    onDirty(offer.id, dirty);
    return () => onDirty(offer.id, false);
  }, [offer.id, dirty, onDirty]);

  // «Deshacer» dura lo que tarda uno en darse cuenta del error.
  useEffect(() => {
    if (undo === null) return;
    const t = window.setTimeout(() => setUndo(null), 10_000);
    return () => window.clearTimeout(t);
  }, [undo]);

  const commit = async (quantity: number, isUndo = false) => {
    if (save.isPending) return;
    const before = offer.quantity;
    try {
      await save.mutateAsync({ offerId: offer.id, quantity });
      setSure(false);
      setUndo(isUndo ? null : before);
      toast.success(isUndo ? `Cupo de ${offer.name} de vuelta en ${count.format(quantity)}.` : `Cupo de ${offer.name}: ${count.format(quantity)}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el cupo.');
    }
  };

  const submit = () => {
    if (!valid || !dirty || below) return;
    if (risky && !sure) {
      setSure(true);
      return;
    }
    void commit(n);
  };

  let note: { tone: 'bad' | 'warn' | 'calm'; text: string } | null = null;
  if (value.trim() === '') note = { tone: 'bad', text: 'Escribe cuántos boletos hay (0 lo deja en pausa).' };
  else if (below) note = { tone: 'bad', text: `Ya se vendieron ${count.format(offer.sold)}: no puede ser menos.` };
  else if (risky && sure) note = { tone: 'warn', text: `Son ${count.format(n)} boletos, antes ${count.format(offer.quantity)}. Toca otra vez para confirmar.` };
  else if (dirty && n >= 1000) note = { tone: 'calm', text: `${count.format(n)} boletos` };
  else if (dirty && n === 0) note = { tone: 'calm', text: 'En 0 este boleto queda en pausa.' };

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
            submit();
          }}
        >
          <label>
            <span>Cupo</span>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={value}
              onChange={(e) => {
                // Se aceptan comas, puntos y espacios pegados («3,000»): solo cuentan los dígitos.
                setValue(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 6));
                setSure(false);
              }}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && dirty) {
                  e.stopPropagation();
                  setValue(String(offer.quantity));
                  setSure(false);
                }
              }}
              aria-label={`Cupo de ${offer.name}`}
              aria-invalid={!valid || below}
              aria-describedby={note ? `cupo-nota-${offer.id}` : undefined}
              data-dirty={dirty && valid && !below}
            />
          </label>
          {dirty ? (
            <button type="submit" className={styles.offerSave} data-sure={risky && sure} disabled={!valid || below || save.isPending}>
              {save.isPending ? 'Guardando…' : risky && sure ? 'Sí, guardar' : 'Guardar'}
            </button>
          ) : undo !== null ? (
            <button type="button" className={styles.offerUndo} disabled={save.isPending} onClick={() => void commit(undo, true)}>
              {save.isPending ? 'Regresando…' : 'Deshacer'}
            </button>
          ) : (
            <span className={styles.offerSaved} aria-hidden="true">
              <ShellIcon name="check" size={14} />
            </span>
          )}
        </form>
      )}
      {note && !seated ? (
        <small id={`cupo-nota-${offer.id}`} className={styles.offerNote} data-tone={note.tone} role={note.tone === 'calm' ? undefined : 'alert'}>
          {note.text}
        </small>
      ) : null}
    </li>
  );
}

function EventBlock({
  orgId,
  event,
  dirty,
  onDirty,
}: {
  orgId: string;
  event: LaunchEvent;
  dirty: boolean;
  onDirty: (offerId: string, dirty: boolean) => void;
}) {
  // La fecha real de apertura: «A la venta» en un evento que abre en enero contradecía a su propia página.
  const saleText = useSaleStatusText(event.id, event.onSale ? event.status : null);
  // Abierta de entrada solo la que pide algo (sin abrir o con un boleto en 0); las demás se resumen en un renglón.
  const [open, setOpen] = useState(() => !event.onSale || event.offers.some((o) => o.quantity === 0));
  const sold = event.offers.reduce((n, o) => n + o.sold, 0);
  const total = event.offers.reduce((n, o) => n + o.quantity, 0);
  return (
    // Con un cupo escrito y sin guardar no se cierra: se perdería de vista.
    <details
      className={styles.event}
      open={open || dirty}
      onToggle={(e) => {
        if (dirty && !e.currentTarget.open) e.currentTarget.open = true;
        else setOpen(e.currentTarget.open);
      }}
    >
      <summary className={styles.eventHead}>
        <span>
          <b>{event.title}</b>
          <small>{when.format(new Date(event.startsAt))}</small>
          <small>
            {total > 0 ? `${count.format(sold)} de ${count.format(total)} vendidos` : 'Falta decir cuántos boletos hay'}
          </small>
        </span>
        <span className={styles.eventChip} data-on={event.onSale && (saleText ?? 'A la venta') === 'A la venta'}>
          {saleText ?? (event.onSale ? 'A la venta' : 'Sin abrir')}
        </span>
        <span className={styles.eventChevron} aria-hidden="true">
          <ShellIcon name="chevronRight" size={16} />
        </span>
      </summary>
      <ul className={styles.offers}>
        {event.offers.map((offer) => (
          <OfferRow key={offer.id} orgId={orgId} offer={offer} seated={event.seated} onDirty={onDirty} />
        ))}
      </ul>
    </details>
  );
}

export function LaunchPanel({ orgId, saleHost }: { orgId: string; saleHost: string }) {
  const toast = useToast();
  const query = useLaunchReport(orgId);
  const goLive = useGoLive(orgId);
  const [confirming, setConfirming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [result, setResult] = useState<GoLiveResult['done'] | null>(null);
  // Cupos escritos y sin guardar: lanzar con ellos a medias emitiría la cantidad vieja.
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(() => new Set());
  const onDirty = useCallback((offerId: string, dirty: boolean) => {
    setDirtyIds((prev) => {
      if (prev.has(offerId) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(offerId);
      else next.delete(offerId);
      return next;
    });
  }, []);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const report = query.data;

  // Al abrir la confirmación el foco cae en «Confirmar»; Esc la cierra y regresa el foco al botón.
  useEffect(() => {
    if (!confirming) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !goLive.isPending) {
        setConfirming(false);
        window.setTimeout(() => goRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirming, goLive.isPending]);

  if (query.error && !report) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!report) {
    // El hueco tiene el alto del tablero real: sin esto «Eventos» brincaba 573 px al llegar los datos.
    return <div className={styles.loadingBox}><Skeleton shape="rect" height="100%" /></div>;
  }

  const run = async () => {
    try {
      const result = await goLive.mutateAsync();
      setConfirming(false);
      setResult(result.done);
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
        <Ring done={done.length} total={report.steps.length} state={report.state} />
        <div className={styles.topText}>
          <h2 id="lanzamiento">{report.headline}</h2>
          <p>
            {report.state === 'live'
              ? `${saleHost} está vendiendo.`
              : report.state === 'ready'
                ? report.open > 0
                  ? 'Los pendientes no detienen la venta; resuélvelos cuando puedas.'
                  : 'Un clic y la plataforma hace el resto.'
                : 'Completa lo marcado en rojo; lo demás lo hace la plataforma.'}
          </p>
        </div>
        <div className={styles.topActions}>
          {report.state === 'ready' && !confirming ? (
            <button
              ref={goRef}
              type="button"
              className={styles.go}
              onClick={() => {
                setResult(null);
                setConfirming(true);
              }}
            >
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
          {/* «Ver la tienda» ya está arriba como «Ver su página» (misma dirección): no se repite. */}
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
          {dirtyIds.size ? (
            <p className={styles.confirmBad} role="alert">
              {dirtyIds.size === 1 ? 'Hay un cupo escrito sin guardar.' : `Hay ${dirtyIds.size} cupos escritos sin guardar.`}{' '}
              <a href="#lanzamiento-boletos">Guárdalo o regrésalo</a> antes de lanzar.
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <button type="button" className={styles.ghost} onClick={() => setConfirming(false)} disabled={goLive.isPending}>
              Cancelar
            </button>
            <button
              ref={confirmRef}
              type="button"
              className={styles.go}
              onClick={() => void run()}
              disabled={goLive.isPending || dirtyIds.size > 0}
              aria-busy={goLive.isPending || undefined}
            >
              {goLive.isPending ? 'Poniendo a la venta…' : 'Confirmar'}
            </button>
          </div>
        </div>
      ) : null}

      {result && !confirming ? (
        <div className={styles.result} role="status">
          <span className={styles.resultMark} aria-hidden="true">
            <ShellIcon name="check" size={16} />
          </span>
          <span className={styles.resultText}>
            <b>{doneText(result)}</b>
            <small>Compruébalo como lo ve el público.</small>
          </span>
          <a className={styles.ghost} href={`https://${saleHost}`} target="_blank" rel="noreferrer">
            Ver la tienda
            <ShellIcon name="external" size={16} />
          </a>
          <button type="button" className={styles.resultClose} aria-label="Cerrar aviso" onClick={() => setResult(null)}>
            <ShellIcon name="close" size={16} />
          </button>
        </div>
      ) : null}

      <div className={styles.body}>
        <div className={styles.col}>
          <h3>{report.open > 0 ? `Por resolver (${report.open})` : pending.length ? 'Lo hace la plataforma' : 'Nada por resolver'}</h3>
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
                Ver {done.length} {done.length === 1 ? 'paso listo' : 'pasos listos'}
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
                <EventBlock
                  key={e.id}
                  orgId={orgId}
                  event={e}
                  dirty={e.offers.some((o) => dirtyIds.has(o.id))}
                  onDirty={onDirty}
                />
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
