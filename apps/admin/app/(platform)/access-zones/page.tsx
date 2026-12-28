'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useCreateAccessZone,
  useDeleteAccessZone,
  useUpdateAccessZone,
  useVenueAccessZones,
  type AccessZoneRow,
} from '@/lib/queries/access-zones';
import { useVenues } from '@/lib/queries/venues';
import { useSession } from '@/lib/use-session';
import { isAccessOpsRole } from '@/components/shell/nav-config';
import page from '@/components/gallery/page.module.scss';
import styles from './access-zones.module.scss';

type ZoneForm = {
  name: string;
  capacity: string;
  gateLabels: string;
};

const EMPTY_FORM: ZoneForm = { name: '', capacity: '', gateLabels: '' };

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
  };
}

export default function AccessZonesPage() {
  const toast = useToast();
  const router = useRouter();
  const { can, role, status } = useSession();
  const canManage = can('access:manage');
  const venuesQuery = useVenues();
  const venues = venuesQuery.data ?? [];

  const [venueId, setVenueId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ZoneForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (isAccessOpsRole(role) || canManage) return;
    router.replace('/access/reports?notice=access-ops-internal');
  }, [canManage, role, router, status]);

  useEffect(() => {
    if (!venueId && venues[0]) setVenueId(venues[0].id);
  }, [venueId, venues]);

  const zonesQuery = useVenueAccessZones(venueId);
  const createZone = useCreateAccessZone(venueId);
  const updateZone = useUpdateAccessZone(venueId);
  const deleteZone = useDeleteAccessZone(venueId);

  const selectedVenue = useMemo(
    () => venues.find((venue) => venue.id === venueId) ?? null,
    [venueId, venues],
  );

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
    setBusy(true);
    try {
      if (editingId) {
        await updateZone.mutateAsync({
          zoneId: editingId,
          name,
          capacity,
          gateLabels,
        });
        toast.success('Zona actualizada');
      } else {
        await createZone.mutateAsync({ name, capacity, gateLabels });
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
    <div className={page.page}>
      <PageHeader
        bordered={false}
        title="Zonas de acceso"
        description="Las áreas que valida el escáner, con sus puertas y su cupo."
        actions={
          <Link href="/scanner" className={page.ghostButton}>
            Abrir escáner
          </Link>
        }
      />

      {/* La consola de ExperienceBT no tiene un cliente activo y no pide recintos: antes se quedaba cargando. */}
      {venuesQuery.isPending && venuesQuery.fetchStatus === 'idle' ? (
        <EmptyState
          title="Las zonas son de cada cliente"
          description="Entra al evento y abre Accesos para ver su puerta."
          illustration="inbox"
          action={
            <Link href="/events" className={page.ghostButton}>
              Ver eventos
            </Link>
          }
        />
      ) : venuesQuery.isPending ? (
        <Skeleton height={40} />
      ) : venuesQuery.error ? (
        <QueryError error={venuesQuery.error} onRetry={() => void venuesQuery.refetch()} />
      ) : venues.length === 0 ? (
        <EmptyState
          title="Sin recintos"
          description="Las zonas pertenecen a un recinto. Se crea junto con el evento."
          illustration="inbox"
        />
      ) : (
        <>
          {venues.length > 1 ? (
            <label className={`${styles.field} ${styles.venue}`}>
              <span>Recinto</span>
              <select
                value={venueId}
                onChange={(e) => {
                  setVenueId(e.target.value);
                  resetForm();
                }}
              >
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>
                    {venue.name}
                    {venue.city ? `, ${venue.city}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className={styles.grid} data-form={canManage || undefined}>
            <section aria-labelledby="zonas">
              <div className={page.panelHead}>
                <h2 id="zonas">{selectedVenue?.name ?? 'Zonas'}</h2>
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

            {canManage ? (
              <section className={styles.side} aria-labelledby="zona-form">
                <div className={page.panelHead}>
                  <h2 id="zona-form">{editingZone ? `Editar ${editingZone.name}` : 'Nueva zona'}</h2>
                </div>
                <form className={styles.form} onSubmit={(e) => void onSubmit(e)}>
                  <label className={styles.field}>
                    <span>Nombre</span>
                    <input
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
                      value={form.gateLabels}
                      onChange={(e) => setForm((prev) => ({ ...prev, gateLabels: e.target.value }))}
                      placeholder="Puerta A, Puerta B"
                      disabled={busy}
                    />
                  </label>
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
        </>
      )}
    </div>
  );
}
