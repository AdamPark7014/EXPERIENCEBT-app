'use client';

import { useQuery } from '@tanstack/react-query';
import { getSaleState } from '@/lib/scheduling-api';

/** Estado real de la venta en línea (el mismo que ve la tienda), compartido por portada y tarjetas. */
export function useSaleState(eventId: string | null | undefined) {
  return useQuery({
    queryKey: ['events', eventId, 'sale-state'],
    queryFn: ({ signal }) => getSaleState(eventId as string, signal),
    enabled: Boolean(eventId),
    staleTime: 60_000,
  }).data;
}

/**
 * Publicado no es vendiendo: si la venta en línea abre después, la pastilla lo dice con la fecha
 * («Venta abre 15 ene»). Devuelve null cuando la etiqueta normal del estado ya es verdad.
 */
export function useSaleStatusText(eventId: string | null | undefined, status: string | null | undefined) {
  const sale = useSaleState(eventId);
  // «Programado» con la tienda cobrando se contradecía con «A la venta» de Fechas y precios.
  if (sale?.canPurchase && status && !['LIVE', 'ON_SALE', 'PUBLISHED'].includes(status.toUpperCase())) {
    return 'A la venta';
  }
  if (status?.toUpperCase() !== 'LIVE' || !sale || sale.canPurchase || sale.reason !== 'NOT_YET_ON_SALE') {
    return null;
  }
  if (!sale.nextChangeAt) return 'Venta por abrir';
  const day = new Date(sale.nextChangeAt)
    .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
    .replace('.', '');
  return `Venta abre ${day}`;
}
