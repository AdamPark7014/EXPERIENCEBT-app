'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Section,
  Skeleton,
} from '@boletera/ui';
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

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación de acceso · personal interno"
        title="Zonas de acceso"
        description="Alta y aforo de zonas. Solo personal interno — el promotor usa Informes de acceso."
        description="Define zonas por venue, aforo y etiquetas de puertas/gates para el escáner."
        actions={
          <Link href="/scanner" className={styles.scannerLink}>
            Ir al escáner
          </Link>
        }
      />

      <Section title="Venue" description="Las zonas pertenecen a un recinto del tenant.">
        {venuesQuery.isPending ? (
          <Skeleton height={40} />
        ) : venuesQuery.error ? (
          <QueryError error={venuesQuery.error} onRetry={() => void venuesQuery.refetch()} />
        ) : venues.length === 0 ? (
          <EmptyState
            title="Sin venues"
            description="Crea un venue antes de configurar zonas de acceso."
            illustration="inbox"
            size="sm"
          />
        ) : (
          <label className={styles.field}>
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
                  {venue.city ? ` · ${venue.city}` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </Section>

      {venueId ? (
        <div className={styles.grid}>
          <Section
            title={editingId ? 'Editar zona' : 'Nueva zona'}
            description={
              canManage
                ? 'Nombre, capacidad opcional y puertas/gates (separadas por coma).'
                : 'Solo lectura: tu rol no puede editar zonas.'
            }
          >
            <form className={styles.form} onSubmit={(e) => void onSubmit(e)}>
              <label className={styles.field}>
                <span>Nombre</span>
                <input
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="General"
                  disabled={!canManage || busy}
                  required
                />
              </label>
              <label className={styles.field}>
                <span>Capacidad</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={form.capacity}
                  onChange={(e) => setForm((prev) => ({ ...prev, capacity: e.target.value }))}
                  placeholder="Opcional"
                  disabled={!canManage || busy}
                />
              </label>
              <label className={styles.field}>
                <span>Puertas / gates</span>
                <textarea
                  value={form.gateLabels}
                  onChange={(e) => setForm((prev) => ({ ...prev, gateLabels: e.target.value }))}
                  placeholder="Puerta A, Puerta B, VIP-1"
                  rows={3}
                  disabled={!canManage || busy}
                />
              </label>
              {canManage ? (
                <div className={styles.formActions}>
                  {editingId ? (
                    <Button type="button" variant="ghost" size="sm" onClick={resetForm} disabled={busy}>
                      Cancelar
                    </Button>
                  ) : null}
                  <Button type="submit" size="sm" disabled={busy || !form.name.trim()}>
                    {editingId ? 'Guardar cambios' : 'Crear zona'}
                  </Button>
                </div>
              ) : null}
            </form>
          </Section>

          <Section
            title="Zonas del recinto"
            description={
              selectedVenue
                ? `${selectedVenue.name}${selectedVenue.city ? ` · ${selectedVenue.city}` : ''}`
                : undefined
            }
          >
            {zonesQuery.isPending ? (
              <div className={styles.list}>
                <Skeleton height={64} />
                <Skeleton height={64} />
              </div>
            ) : zonesQuery.error ? (
              <QueryError error={zonesQuery.error} onRetry={() => void zonesQuery.refetch()} />
            ) : (zonesQuery.data ?? []).length === 0 ? (
              <EmptyState
                title="Sin zonas"
                description="Crea al menos una zona (General, VIP…) para vincular el escáner."
                illustration="inbox"
                size="sm"
              />
            ) : (
              <ul className={styles.list}>
                {(zonesQuery.data ?? []).map((zone) => (
                  <li key={zone.id} className={styles.zoneCard}>
                    <div className={styles.zoneHead}>
                      <strong>{zone.name}</strong>
                      <Badge tone="neutral" variant="outline" size="sm">
                        {zone.slug}
                      </Badge>
                    </div>
                    <div className={styles.zoneMeta}>
                      <span>
                        Capacidad:{' '}
                        {zone.capacity != null ? zone.capacity.toLocaleString('es-MX') : '—'}
                      </span>
                      <span>Escaneos: {zone._count?.scans ?? 0}</span>
                    </div>
                    {zone.gateLabels.length > 0 ? (
                      <div className={styles.gates}>
                        {zone.gateLabels.map((label) => (
                          <Badge key={label} tone="accent" variant="soft" size="sm">
                            {label}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.muted}>Sin etiquetas de puerta</p>
                    )}
                    {canManage ? (
                      <div className={styles.zoneActions}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => setEditingId(zone.id)}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void onDelete(zone)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      ) : null}
    </div>
  );
}
