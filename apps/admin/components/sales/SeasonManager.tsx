'use client';

import { useState } from 'react';
import { Button, EmptyState, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { useSaveSeasonPass, useSeasonDates, useSeasonPasses, type SeasonDate, type SeasonPass } from '@/lib/queries/season';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import styles from './season.module.scss';

type PassForm = {
  name: string;
  seasonLabel: string;
  description: string;
  price: string;
  maxQuantity: string;
  onlineSale: boolean;
  /** Fecha elegida → boleto que da. */
  dates: Record<string, string>;
};

const EMPTY: PassForm = {
  name: '',
  seasonLabel: '',
  description: '',
  price: '',
  maxQuantity: '100',
  onlineSale: true,
  dates: {},
};

const money = (value: number) => value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Mexico_City',
  });

const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '');

function toForm(pass: SeasonPass): PassForm {
  return {
    name: pass.name,
    seasonLabel: pass.seasonLabel,
    description: pass.description ?? '',
    price: String(Number(pass.price)),
    maxQuantity: String(pass.maxQuantity),
    onlineSale: pass.onlineSale,
    dates: Object.fromEntries(pass.events.map((e) => [e.event.id, e.offerId ?? ''])),
  };
}

const sameDates = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([id, offer]) => b[id] === offer);

/** La temporada va de la primera a la última fecha elegida. */
function span(dates: SeasonDate[]) {
  const start = Math.min(...dates.map((d) => Date.parse(d.startsAt)));
  const end = Math.max(...dates.map((d) => Date.parse(d.endsAt ?? d.startsAt)));
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(Math.max(end, start + 3_600_000)).toISOString() };
}

function saleState(pass: SeasonPass): string {
  if (!pass.active) return 'Cerrado';
  if (pass.soldQuantity >= pass.maxQuantity) return 'Agotado';
  return pass.onlineSale ? 'A la venta en la tienda' : 'Fuera de la tienda';
}

/** Abonos de un cliente: crear, editar, cerrar y ver cuántos van. */
export function SeasonManager({ organizationId }: { organizationId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const canManage = can('event:write');
  const passes = useSeasonPasses(organizationId);
  const upcoming = useSeasonDates(organizationId, canManage);
  const save = useSaveSeasonPass(organizationId);

  const [editing, setEditing] = useState<SeasonPass | null>(null);
  const [form, setForm] = useState<PassForm>(EMPTY);
  const set = (patch: Partial<PassForm>) => setForm((prev) => ({ ...prev, ...patch }));

  function edit(pass: SeasonPass | null) {
    setEditing(pass);
    setForm(pass ? toForm(pass) : EMPTY);
  }

  const sold = Boolean(editing && editing.soldQuantity > 0);
  const chosen = (upcoming.data ?? []).filter((d) => d.id in form.dates);
  const separate = chosen.reduce(
    (sum, d) => sum + Number(d.offers.find((o) => o.id === form.dates[d.id])?.basePrice ?? 0),
    0,
  );

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const price = Number(form.price);
    const maxQuantity = Math.floor(Number(form.maxQuantity));
    if (!(price > 0)) return toast.error('Escribe el precio del abono');
    if (!(maxQuantity >= 1)) return toast.error('Escribe cuántos abonos hay');
    const slug = slugOf(form.name);
    if (!slug) return toast.error('Escribe el nombre del abono');
    const datesChanged = !editing || !sameDates(form.dates, toForm(editing).dates);
    if (datesChanged && !chosen.length) return toast.error('Elige al menos una fecha');
    if (datesChanged && chosen.some((d) => !form.dates[d.id])) return toast.error('Elige el boleto de cada fecha');

    try {
      await save.mutateAsync({
        ...(editing ? { id: editing.id } : { slug }),
        name: form.name.trim(),
        description: form.description.trim(),
        seasonLabel:
          form.seasonLabel.trim() || editing?.seasonLabel || String(new Date(chosen[0]!.startsAt).getFullYear()),
        price,
        maxQuantity,
        onlineSale: form.onlineSale,
        ...(datesChanged
          ? { ...span(chosen), dates: chosen.map((d) => ({ eventId: d.id, offerId: form.dates[d.id]! })) }
          : {}),
      });
      toast.success(editing ? 'Abono actualizado' : 'Abono creado');
      edit(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el abono');
    }
  }

  async function toggle(pass: SeasonPass) {
    try {
      await save.mutateAsync({ id: pass.id, active: !pass.active });
      toast.success(pass.active ? 'Abono cerrado: ya no se vende' : 'Abono abierto');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el abono');
    }
  }

  const rows = passes.data ?? [];

  return (
    <div className={styles.grid} data-form={canManage || undefined}>
      <section aria-labelledby="abonos">
        <div className={page.panelHead}>
          <h2 id="abonos">Tus abonos</h2>
          {rows.length ? <p>{rows.length === 1 ? '1 abono' : `${rows.length} abonos`}</p> : null}
        </div>
        {passes.isPending ? (
          <div className={styles.skeletons} role="status" aria-label="Cargando abonos">
            <Skeleton height={56} />
            <Skeleton height={56} />
          </div>
        ) : passes.error ? (
          <QueryError error={passes.error} onRetry={() => void passes.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Todavía no hay abonos"
            description="Elige las fechas, el boleto de cada una y un precio por todo."
            illustration="inbox"
            size="sm"
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((pass) => (
              <li key={pass.id} className={styles.row} data-editing={pass.id === editing?.id || undefined}>
                <span className={styles.who}>
                  <b>{pass.name}</b>
                  <small>
                    {pass.events.length === 1 ? '1 fecha' : `${pass.events.length} fechas`} · {money(Number(pass.price))}
                  </small>
                  <small>{saleState(pass)}</small>
                </span>
                <span className={styles.figures}>
                  {pass.soldQuantity.toLocaleString('es-MX')} de {pass.maxQuantity.toLocaleString('es-MX')}
                  <small>vendidos</small>
                </span>
                {canManage ? (
                  <span className={styles.actions}>
                    <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={() => edit(pass)}>
                      Editar
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => void toggle(pass)}>
                      {pass.active ? 'Cerrar' : 'Abrir'}
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Con la lista y las fechas ya puestas: en teléfono va debajo y brincaba al cargar. */}
      {canManage && !passes.isPending && !upcoming.isPending ? (
        <section className={styles.side} aria-labelledby="abono-form">
          <div className={page.panelHead}>
            <h2 id="abono-form">{editing ? `Editar ${editing.name}` : 'Nuevo abono'}</h2>
          </div>
          <form className={styles.form} onSubmit={(e) => void onSubmit(e)}>
            <label className={styles.field}>
              <span>Nombre</span>
              <input
                autoComplete="off"
                value={form.name}
                maxLength={100}
                placeholder="Abono de temporada"
                onChange={(e) => set({ name: e.target.value })}
                required
              />
            </label>

            <fieldset className={styles.dates} disabled={sold || save.isPending}>
              <legend>Fechas que incluye</legend>
              {sold ? <p className={styles.note}>Ya se vendió, así que sus fechas no se pueden cambiar.</p> : null}
              {upcoming.isPending ? (
                <Skeleton height={44} />
              ) : upcoming.error ? (
                <QueryError error={upcoming.error} onRetry={() => void upcoming.refetch()} />
              ) : upcoming.data.length === 0 ? (
                <p className={styles.note}>No tienes fechas por venir con boletos.</p>
              ) : (
                upcoming.data.map((date) => {
                  const picked = date.id in form.dates;
                  return (
                    <div key={date.id} className={styles.date}>
                      <label className={styles.choice}>
                        <input
                          type="checkbox"
                          checked={picked}
                          onChange={() => {
                            const { [date.id]: _, ...rest } = form.dates;
                            set({ dates: picked ? rest : { ...rest, [date.id]: date.offers[0]!.id } });
                          }}
                        />
                        <span>
                          {date.title}
                          <small>
                            {day(date.startsAt)}
                            {date.status === 'DRAFT' ? ' · sin publicar' : ''}
                          </small>
                        </span>
                      </label>
                      {picked ? (
                        <label className={styles.field}>
                          <select
                            aria-label={`Boleto para ${date.title}`}
                            value={form.dates[date.id]}
                            onChange={(e) => set({ dates: { ...form.dates, [date.id]: e.target.value } })}
                          >
                            {form.dates[date.id] ? null : <option value="">Elige el boleto</option>}
                            {date.offers.map((offer) => (
                              <option key={offer.id} value={offer.id}>
                                {offer.name}, {money(Number(offer.basePrice))}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                    </div>
                  );
                })
              )}
            </fieldset>

            <div className={styles.pair}>
              <label className={styles.field}>
                <span>Precio por persona</span>
                <input
                  autoComplete="off"
                  type="number"
                  min={0.01}
                  step={0.01}
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => set({ price: e.target.value })}
                  required
                />
              </label>
              <label className={styles.field}>
                <span>Cuántos hay</span>
                <input
                  autoComplete="off"
                  type="number"
                  min={Math.max(1, editing?.soldQuantity ?? 1)}
                  inputMode="numeric"
                  value={form.maxQuantity}
                  onChange={(e) => set({ maxQuantity: e.target.value })}
                  required
                />
              </label>
            </div>
            {separate > 0 ? <p className={styles.note}>Comprados por separado cuestan {money(separate)}.</p> : null}

            <label className={styles.field}>
              <span>
                Temporada <small>opcional</small>
              </span>
              <input
                autoComplete="off"
                value={form.seasonLabel}
                maxLength={80}
                placeholder="Primavera 2027"
                onChange={(e) => set({ seasonLabel: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>
                Descripción <small>opcional</small>
              </span>
              <textarea
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
              />
            </label>
            <label className={styles.choice}>
              <input type="checkbox" checked={form.onlineSale} onChange={(e) => set({ onlineSale: e.target.checked })} />
              Vender en la tienda en línea
            </label>

            <div className={styles.actions}>
              <Button type="submit" size="sm" disabled={save.isPending || !form.name.trim()}>
                {editing ? 'Guardar cambios' : 'Crear abono'}
              </Button>
              {editing ? (
                <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => edit(null)}>
                  Cancelar
                </Button>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
