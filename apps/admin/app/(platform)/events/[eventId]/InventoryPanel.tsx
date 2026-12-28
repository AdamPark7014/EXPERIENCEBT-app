'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
} from '@boletera/ui';
import type { InventoryMetrics } from '@boletera/shared';
import type { SeatMapData } from '@boletera/shared';
import { flatSeats, normalizeSeatMap, resolveOfferForSection } from '@boletera/venue-engine';
import type { EventHub } from '@/lib/platform-api';
import { useVenueLayout } from '@/lib/queries/venues';
import { formatCount, formatPercentPoints } from './format';
import styles from './event-hub.module.scss';

const Venue3DViewer = dynamic(
  () => import('@boletera/venue-3d').then((m) => m.Venue3DViewer),
  { ssr: false },
);

const API = process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://localhost:4000/api/v1';

type SeatStatus = 'available' | 'held' | 'sold' | 'blocked';

type Props = {
  eventId: string;
  hub: EventHub;
  inventoryMetrics: InventoryMetrics | undefined;
  inventoryLoading: boolean;
  inventoryError: string | null;
  canManageVenue: boolean;
};

export function InventoryPanel({
  eventId,
  hub,
  inventoryMetrics,
  inventoryLoading,
  inventoryError,
  canManageVenue,
}: Props) {
  const venueId = hub.event.venue?.id ?? hub.event.venueId ?? '';
  const layoutQuery = useVenueLayout(canManageVenue ? venueId : '');
  const [seats3dStatus, setSeats3dStatus] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/3d/events/${eventId}/interactive`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { statusBySeat?: Record<string, string> } | null) => {
        if (!cancelled && data?.statusBySeat) setSeats3dStatus(data.statusBySeat);
      })
      .catch(() => {
        if (!cancelled) setSeats3dStatus({});
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const venueMapData: SeatMapData | null = layoutQuery.data?.layout.mapData ?? null;
  const normalizedVenueMap = useMemo(
    () => (venueMapData ? normalizeSeatMap(venueMapData) : null),
    [venueMapData],
  );

  const seatsFor3d = useMemo(() => {
    if (!normalizedVenueMap) return [];
    const offers = hub.event.offers ?? [];
    return flatSeats(normalizedVenueMap).map((seat) => {
      const section = normalizedVenueMap.sections.find((item) => item.id === seat.sectionId);
      const offer = resolveOfferForSection(offers, section?.slug ?? '', seat.sectionName);
      const rawStatus = seats3dStatus[seat.id];
      const status: SeatStatus = seat.visibility?.blocked
        ? 'blocked'
        : rawStatus === 'held' ||
            rawStatus === 'sold' ||
            rawStatus === 'blocked' ||
            rawStatus === 'available'
          ? rawStatus
          : 'available';
      return {
        id: seat.id,
        label: seat.label,
        x: seat.x,
        y: seat.y,
        z: seat.position?.y ?? seat.elevation ?? 0,
        rotation: seat.rotation,
        row: seat.row,
        elevation: seat.elevation,
        position: seat.position,
        rotation3d: seat.rotation3d,
        coord3d: seat.coord3d,
        visibility: seat.visibility,
        section: seat.sectionName,
        color: seat.sectionColor,
        price: offer ? Number(offer.basePrice) : undefined,
        levelId: seat.levelId,
        status,
      };
    });
  }, [normalizedVenueMap, hub.event.offers, seats3dStatus]);

  const zones =
    inventoryMetrics?.byZone.filter((row) => row.eventId === eventId) ?? [];
  const summary = inventoryMetrics?.summary;
  const hubInv = hub.inventory;

  return (
    <div
      className={styles.tabPanel}
      role="tabpanel"
      aria-label="Zonas y mapa"
    >
      <div className={styles.statGrid} aria-label="Boletos del evento">
        <article className={styles.statCard}>
          <span>Boletos</span>
          <strong>{formatCount(hubInv.total)}</strong>
          <small>{formatPercentPoints(hubInv.occupancyPercent)} vendido</small>
        </article>
        <article className={styles.statCard}>
          <span>Vendidos</span>
          <strong>{formatCount(hubInv.sold)}</strong>
        </article>
        <article className={styles.statCard}>
          <span>Disponibles</span>
          <strong>{formatCount(hubInv.available)}</strong>
        </article>
        <article className={styles.statCard}>
          <span>Apartados</span>
          <strong>{formatCount(hubInv.held)}</strong>
        </article>
        {summary && summary.blocked > 0 ? (
          <article className={styles.statCard}>
            <span>Bloqueados</span>
            <strong>{formatCount(summary.blocked)}</strong>
          </article>
        ) : null}
      </div>

      <Card variant="outline" padding="md">
        <CardHeader as="h2" title="Por zona" />
        {inventoryError ? (
          <EmptyState
            title="No se pudieron cargar las zonas"
            description={inventoryError}
            illustration="error"
            tone="danger"
            size="sm"
          />
        ) : inventoryLoading && zones.length === 0 ? (
          <EmptyState
            title="Cargando zonas…"
            description="Un momento."
            illustration="inbox"
            size="sm"
          />
        ) : zones.length === 0 ? (
          <EmptyState
            title="Todavía no hay zonas"
            description="Aparecen en cuanto el evento tenga boletos."
            illustration="seats"
            size="sm"
          />
        ) : (
          <>
          <div className={styles.tableWrap} role="region" aria-label="Zonas del evento">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Zona</th>
                  <th scope="col">Vendidos</th>
                  <th scope="col">Quedan</th>
                  <th scope="col">Libre</th>
                  <th scope="col">Ritmo</th>
                  <th scope="col">Se agota en</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.offerId}>
                    <td>{zone.tierName || zone.zone}</td>
                    <td>{formatCount(zone.soldQuantity)}</td>
                    <td>{formatCount(zone.remainingQuantity)}</td>
                    <td>
                      <Badge
                        tone={
                          zone.availabilityPercent < 15
                            ? 'danger'
                            : zone.availabilityPercent < 40
                              ? 'warning'
                              : 'success'
                        }
                        variant="soft"
                        size="sm"
                      >
                        {formatPercentPoints(zone.availabilityPercent)}
                      </Badge>
                    </td>
                    <td>{zone.sellThroughVelocity.toLocaleString('es-MX', { maximumFractionDigits: 1 })} al día</td>
                    <td>
                      {zone.daysToSellOut == null
                        ? '—'
                        : zone.daysToSellOut > 365
                          ? 'Más de un año'
                          : `${formatCount(Math.round(zone.daysToSellOut))} días`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={styles.zoneRows} aria-label="Zonas">
            {zones.map((zone) => (
              <li key={zone.offerId}>
                <div>
                  <strong>{zone.tierName || zone.zone}</strong>
                  <span>
                    {formatCount(zone.soldQuantity)} vendidos · quedan {formatCount(zone.remainingQuantity)}
                  </span>
                </div>
                <Badge
                  tone={zone.availabilityPercent < 15 ? 'danger' : zone.availabilityPercent < 40 ? 'warning' : 'success'}
                  variant="soft"
                  size="sm"
                >
                  {formatPercentPoints(zone.availabilityPercent)} libre
                </Badge>
              </li>
            ))}
          </ul>
          </>
        )}
      </Card>

      {canManageVenue ? (
      <Card variant="outline" padding="md">
        <CardHeader as="h2"
          title="Mapa en 3D"
          description="Cada asiento: libre, apartado o vendido."
          actions={
            venueId ? (
              <Link href={`/venues/${venueId}/map`}>
                <Button type="button" variant="outline" size="sm">
                  Editar mapa
                </Button>
              </Link>
            ) : undefined
          }
        />
        {!venueId ? (
          <EmptyState
            title="Evento sin recinto"
            description="Asigna un recinto para ver el mapa 3D."
            illustration="seats"
            size="sm"
          />
        ) : layoutQuery.isPending ? (
          <EmptyState
            title="Cargando mapa…"
            description="Un momento."
            illustration="inbox"
            size="sm"
          />
        ) : layoutQuery.error ? (
          <EmptyState
            title="No se pudo cargar el mapa"
            description={
              layoutQuery.error instanceof Error
                ? layoutQuery.error.message
                : 'No se pudo cargar el mapa del recinto.'
            }
            illustration="error"
            tone="danger"
            size="sm"
          />
        ) : seatsFor3d.length === 0 ? (
          <EmptyState
            title="Este recinto no tiene asientos numerados"
            description="Se vende por zona. Si quieres vender asiento por asiento, dibújalos en el mapa del recinto."
            illustration="seats"
            size="sm"
          />
        ) : (
          <div className={styles.mapFrame}>
            <Venue3DViewer
              mode="orbit"
              hud={{ badge: false }}
              seats={seatsFor3d}
              currency="MXN"
              stage={normalizedVenueMap?.venue?.stage}
              aisles={normalizedVenueMap?.venue?.aisles}
              obstacles={normalizedVenueMap?.venue?.obstacles}
              stairs={normalizedVenueMap?.venue?.stairs}
              exits={normalizedVenueMap?.venue?.exits}
              furniture={normalizedVenueMap?.venue?.furniture}
              focusPoints={normalizedVenueMap?.venue?.focusPoints}
              levels={normalizedVenueMap?.venue?.levels}
              mapData={normalizedVenueMap}
            />
          </div>
        )}
      </Card>
      ) : null}
    </div>
  );
}
