'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
} from '@boletera/ui';
import { useVenues } from '@/lib/queries';
import { useCreateAccessZone, useAccessZones } from '@/lib/queries/access-control';
import { RequireAccessOps } from '@/components/shell/RequireAccessOps';
import styles from '../access-control.module.scss';

export default function AccessZonesPage() {
  const zones = useAccessZones();
  const venues = useVenues();
  const create = useCreateAccessZone();
  const [venueId, setVenueId] = useState('');
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const rows = zones.data?.zones ?? [];
  const venueOptions = venues.data ?? [];

  const selectedVenueId = useMemo(() => {
    if (venueId) return venueId;
    return venueOptions[0]?.id ?? '';
  }, [venueId, venueOptions]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!selectedVenueId || !name.trim()) {
      setFormError('Elige un venue y un nombre de zona.');
      return;
    }
    try {
      await create.mutateAsync({
        venueId: selectedVenueId,
        name: name.trim(),
        capacity: capacity.trim() ? Number(capacity) : undefined,
      });
      setName('');
      setCapacity('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo crear la zona');
    }
  }

  return (
    <RequireAccessOps>
    <div className={styles.page}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Zonas de acceso"
        description="AccessZone por venue: puertas, aforo y destino de los escaneos."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Zonas' },
        ]}
        actions={
          <Link href="/scanner" className={styles.note}>
            Abrir escáner →
          </Link>
        }
      />

      <Card padding="md">
        <CardHeader
          title="Zonas registradas"
          description="Datos reales de AccessZone · sin inventar puertas"
          actions={
            <Badge tone={rows.length ? 'success' : 'neutral'} variant="soft" size="sm">
              {rows.length} zona(s)
            </Badge>
          }
        />

        {zones.isError ? (
          <EmptyState
            title="No se pudieron cargar las zonas"
            description={zones.error instanceof Error ? zones.error.message : 'Error de API'}
            illustration="error"
            tone="danger"
            action={
              <Button type="button" size="sm" onClick={() => void zones.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : zones.isPending && rows.length === 0 ? (
          <EmptyState title="Cargando zonas…" illustration="inbox" size="sm" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Sin zonas de acceso"
            description="Crea la primera puerta o área. Hasta entonces, el tráfico de métricas se agrupa como “Sin zona”."
            illustration="inbox"
            hints={[
              'Elige el venue del evento',
              'Nombra la puerta (ej. Acceso principal)',
              'Opcional: capacidad de la zona',
            ]}
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Zonas de acceso">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Zona</th>
                  <th scope="col">Venue</th>
                  <th scope="col">Capacidad</th>
                  <th scope="col">Escaneos</th>
                  <th scope="col">Slug</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((zone) => (
                  <tr key={zone.id}>
                    <td>{zone.name}</td>
                    <td>{zone.venueName}</td>
                    <td>{zone.capacity ?? '—'}</td>
                    <td>{zone.scanCount}</td>
                    <td className={styles.mono}>{zone.slug}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form className={styles.formRow} onSubmit={(e) => void onSubmit(e)}>
          <label className={styles.field}>
            <span>Venue</span>
            <select
              value={selectedVenueId}
              onChange={(e) => setVenueId(e.target.value)}
              disabled={venues.isPending || venueOptions.length === 0}
            >
              {venueOptions.length === 0 ? (
                <option value="">Sin venues</option>
              ) : (
                venueOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))
              )}
            </select>
          </label>
          <label className={styles.field}>
            <span>Nombre</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acceso principal"
              autoComplete="off"
            />
          </label>
          <label className={styles.field} style={{ flex: '0 1 7rem' }}>
            <span>Capacidad</span>
            <input
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="Opcional"
              inputMode="numeric"
            />
          </label>
          <Button type="submit" size="sm" loading={create.isPending} disabled={!venueOptions.length}>
            Crear zona
          </Button>
        </form>
        {formError ? (
          <p className={styles.note} role="alert">
            {formError}
          </p>
        ) : null}
        {venueOptions.length === 0 ? (
          <p className={styles.note}>
            No hay venues en la org. Crea uno desde el mapa/estudio o el seed demo antes de definir
            zonas.{' '}
            <Link href="/events">Ir a eventos</Link>
          </p>
        ) : null}
      </Card>
    </div>
    </RequireAccessOps>
  );
}
