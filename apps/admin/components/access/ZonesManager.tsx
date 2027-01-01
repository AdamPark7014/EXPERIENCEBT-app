'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, EmptyState, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useCreateAccessZone,
  useDeleteAccessZone,
  useUpdateAccessZone,
  useVenueAccessZones,
  useZoneTicketTypes,
  type AccessZoneRow,
} from '@/lib/queries/access-zones';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import styles from './zones.module.scss';

type ZoneForm = {
  name: string;
  capacity: string;
  gateLabels: string;
  restricted: boolean;
  offerIds: string[];
};

const EMPTY_FORM: ZoneForm = { name: '', capacity: '', gateLabels: '', restricted: false, offerIds: [] };

function admits(zone: AccessZoneRow, current: ReadonlySet<string>): string {
  if (!zone.restricted) return 'Entra cualquier boleto';
  const names = [...new Set(zone.offers.filter((offer) => current.has(offer.id)).map((offer) => offer.name))];
  return names.length ? `Solo ${names.join(', ')}` : 'Ningún boleto entra por aquí';
}

function parseGateLabels(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[,;\n]+/)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ].slice(0, 24);
}

function toForm(zone: AccessZoneRow | null): ZoneForm {
  if (!zone) return EMPTY_FORM;
  return {
    name: zone.name,
    capacity: zone.capacity != null ? String(zone.capacity) : '',
    gateLabels: zone.gateLabels.join(', '),
    restricted: zone.restricted,
    offerIds: zone.offers.map((offer) => offer.id),
  };
}

/** Zonas de un recinto: sus puertas, su cupo y qué boletos entran por cada una. */
export function ZonesManager({ venueId, title }: { venueId: string; title: string }) {
  const toast = useToast();
  const { can } = useSession();
  const canManage = can('access:manage');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ZoneForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  const zonesQuery = useVenueAccessZones(venueId);
  const ticketTypes = useZoneTicketTypes(venueId, canManage);
  const currentOffers = useMemo(
    () => new Set((ticketTypes.data ?? []).flatMap((event) => event.offers.map((offer) => offer.id))),
    [ticketTypes.data],
  );
  const createZone = useCreateAccessZone(venueId);
  const updateZone = useUpdateAccessZone(venueId);
  const deleteZone = useDeleteAccessZone(venueId);

  const editingZone = useMemo(
    () => (zonesQuery.data ?? []).find((zone) => zone.id === editingId) ?? null,
    [editingId, zonesQuery.data],
  );

  useEffect(() => {
    setForm(toForm(editingZone));
  }, [editingZone]);

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canManage || !venueId) return;
    const name = form.name.trim();
    if (!name) {
      toast.error('El nombre de la zona es obligatorio');
      return;
    }
    const capacityRaw = form.capacity.trim();
    const capacity =
      capacityRaw === ''
        ? null
        : Number.isFinite(Number(capacityRaw))
          ? Math.max(0, Math.floor(Number(capacityRaw)))
          : null;
    if (capacityRaw !== '' && capacity === null) {
      toast.error('Capacidad inválida');
      return;
    }
    const gateLabels = parseGateLabels(form.gateLabels);
    const { restricted } = form;
    // Sin la lista de boletos no se sabe qué hay marcado: se deja como estaba en el servidor.
    const offerIds = ticketTypes.data ? form.offerIds.filter((id) => currentOffers.has(id)) : undefined;
    setBusy(true);
    try {
      if (editingId) {
        await updateZone.mutateAsync({
          zoneId: editingId,
          name,
          capacity,
          gateLabels,
          restricted,
          offerIds,
        });
        toast.success('Zona actualizada');
      } else {
        await createZone.mutateAsync({ name, capacity, gateLabels, restricted, offerIds });
        toast.success('Zona creada');
      }
      resetForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la zona');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(zone: AccessZoneRow) {
    if (!canManage) return;
    if (!window.confirm(`¿Eliminar la zona «${zone.name}»?`)) return;
    setBusy(true);
    try {
      await deleteZone.mutateAsync(zone.id);
      if (editingId === zone.id) resetForm();
      toast.success('Zona eliminada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar');
    } finally {
      setBusy(false);
    }
  }

  const zones = zonesQuery.data ?? [];

  return (
    <div className={styles.grid} data-form={canManage || undefined}>
      <section aria-labelledby="zonas">
        <div className={page.panelHead}>
          <h2 id="zonas">{title}</h2>
          {zones.length ? <p>{zones.length === 1 ? '1 zona' : `${zones.length} zonas`}</p> : null}
        </div>
        {zonesQuery.isPending ? (
          <div className={styles.skeletons} role="status" aria-label="Cargando zonas">
            <Skeleton height={56} />
            <Skeleton height={56} />
          </div>
        ) : zonesQuery.error ? (
          <QueryError error={zonesQuery.error} onRetry={() => void zonesQuery.refetch()} />
        ) : zones.length === 0 ? (
          <EmptyState
            title="Este recinto no tiene zonas"
            description="Crea una para separar entradas, por ejemplo General y VIP."
            illustration="inbox"
            size="sm"
          />
        ) : (
          <ul className={styles.list}>
            {zones.map((zone) => (
              <li key={zone.id} className={styles.row} data-editing={zone.id === editingId || undefined}>
                <span className={styles.who}>
                  <b>{zone.name}</b>
                  <small>{zone.gateLabels.length ? zone.gateLabels.join(', ') : 'Sin puertas asignadas'}</small>
                  {ticketTypes.data || !zone.restricted ? <small>{admits(zone, currentOffers)}</small> : null}
                </span>
                <span className={styles.figures}>
                  {zone.capacity != null ? `Cupo ${zone.capacity.toLocaleString('es-MX')}` : 'Sin límite de cupo'}
                  <small>
                    {(zone._count?.scans ?? 0).toLocaleString('es-MX')} {zone._count?.scans === 1 ? 'lectura' : 'lecturas'}
                  </small>
                </span>
                {canManage ? (
                  <span className={styles.actions}>
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setEditingId(zone.id)}>
                      Editar
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void onDelete(zone)}>
                      Eliminar
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Con la lista ya puesta: en teléfono va debajo y brincaba al cargar. */}
      {canManage && !zonesQuery.isPending ? (
        <section className={styles.side} aria-labelledby="zona-form">
          <div className={page.panelHead}>
            <h2 id="zona-form">{editingZone ? `Editar ${editingZone.name}` : 'Nueva zona'}</h2>
          </div>
          <form className={styles.form} autoComplete="off" onSubmit={(e) => void onSubmit(e)}>
            <label className={styles.field}>
              <span>Nombre</span>
              <input
                autoComplete="off"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="General"
                disabled={busy}
                required
              />
            </label>
            <label className={styles.field}>
              <span>
                Cupo <small>opcional</small>
              </span>
              <input
                autoComplete="off"
                type="number"
                min={0}
                inputMode="numeric"
                value={form.capacity}
                onChange={(e) => setForm((prev) => ({ ...prev, capacity: e.target.value }))}
                disabled={busy}
              />
            </label>
            <label className={styles.field}>
              <span>
                Puertas <small>separadas por coma</small>
              </span>
              <input
                autoComplete="off"
                value={form.gateLabels}
                onChange={(e) => setForm((prev) => ({ ...prev, gateLabels: e.target.value }))}
                placeholder="Puerta A, Puerta B"
                disabled={busy}
              />
            </label>
            <fieldset className={styles.tickets} disabled={busy}>
              <legend>Qué boletos entran</legend>
              <label className={styles.choice}>
                <input
                  type="radio"
                  name="restricted"
                  checked={!form.restricted}
                  onChange={() => setForm((prev) => ({ ...prev, restricted: false }))}
                />
                Cualquier boleto del evento
              </label>
              <label className={styles.choice}>
                <input
                  type="radio"
                  name="restricted"
                  checked={form.restricted}
                  onChange={() => setForm((prev) => ({ ...prev, restricted: true }))}
                />
                Solo los que elija
              </label>
              {!form.restricted ? null : ticketTypes.isPending ? (
                <Skeleton height={44} />
              ) : ticketTypes.error ? (
                <QueryError error={ticketTypes.error} onRetry={() => void ticketTypes.refetch()} />
              ) : (
                <>
                  {ticketTypes.data.map((event) => (
                    <div key={event.id} className={styles.event} role="group" aria-label={event.title}>
                      <b>{event.title}</b>
                      <small>
                        {new Date(event.startsAt).toLocaleDateString('es-MX', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          timeZone: 'America/Mexico_City',
                        })}
                      </small>
                      {event.offers.map((offer) => (
                        <label key={offer.id} className={styles.choice}>
                          <input
                            type="checkbox"
                            checked={form.offerIds.includes(offer.id)}
                            onChange={(e) => {
                              const { checked } = e.target;
                              setForm((prev) => ({
                                ...prev,
                                offerIds: checked
                                  ? [...prev.offerIds, offer.id]
                                  : prev.offerIds.filter((id) => id !== offer.id),
                              }));
                            }}
                          />
                          {offer.name}
                        </label>
                      ))}
                    </div>
                  ))}
                  {form.offerIds.some((id) => currentOffers.has(id)) ? null : (
                    <p className={styles.note}>Sin boletos marcados, nadie entra por esta zona con boleto.</p>
                  )}
                </>
              )}
            </fieldset>
            <div className={styles.actions}>
              <Button type="submit" size="sm" disabled={busy || !form.name.trim()}>
                {editingId ? 'Guardar cambios' : 'Crear zona'}
              </Button>
              {editingId ? (
                <Button type="button" variant="ghost" size="sm" onClick={resetForm} disabled={busy}>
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
