'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

/** Dinero de un corte. Los campos internos solo llegan al equipo de ExperienceBT. */
export type ReportMoney = {
  orders: number;
  tickets: number;
  /** Venta de boletos (precio del boleto). */
  gross: number;
  /** Lo que le toca al cliente: boletos menos comisión. */
  net: number;
  serviceFees?: number;
  commission?: number;
  total?: number;
  margin?: number;
};

export type EventReport = {
  /** `operations`: sin dinero (encargado del recinto); la API no manda `gross`, `net`, `price` ni montos. */
  view: 'internal' | 'promoter' | 'operations';
  event: {
    id: string;
    title: string;
    slug: string;
    status: string;
    image: string | null;
    bannerImage: string | null;
    startsAt: string;
    endsAt: string | null;
    timezone: string;
    venue: { id: string; name: string; city: string | null } | null;
    archived: boolean;
    hasSeatMap: boolean;
    layoutId: string | null;
  };
  organization: { id: string; name: string; slug: string; logoUrl: string | null; commissionRate?: number };
  totals: ReportMoney;
  refunds: { orders: number; amount: number };
  byChannel: Array<ReportMoney & { channel: string }>;
  byDay: Array<ReportMoney & { date: string }>;
  zones: Array<{
    id: string;
    name: string;
    zone: string;
    price: number;
    capacity: number;
    sold: number;
    held: number;
    gross: number;
  }>;
  capacity: { total: number; sold: number; available: number; inside: number; entered: number };
  /** `people`: personas distintas que entraron ese día (no escaneos). */
  accessByDay: Array<{ date: string; entries: number; exits: number; people?: number }>;
  /** Solo en eventos de registro (gafetes sin cobro). */
  registration?: RegistrationReport | null;
  generatedAt: string;
};

export type RankedItem = { label: string; total: number };

export type RegistrationReport = {
  registered: number;
  /** Personas que entraron al menos una vez. */
  entered: number;
  /** Registradas en la mesa el día del evento. */
  onSite: number;
  /** Con gafete impreso. */
  printed: number;
  byType: Array<{ name: string; registered: number; entered: number }>;
  top: {
    companies: RankedItem[];
    sectors: RankedItem[];
    interests: RankedItem[];
    schools: RankedItem[];
    careers: RankedItem[];
    /** Área de interés general que marcó cada registro. */
    areas?: RankedItem[];
  };
};

export function useEventReport(eventId: string) {
  return useQuery({
    queryKey: queryKeys.events.report(eventId),
    queryFn: ({ signal }) =>
      http<EventReport>(`/admin/events/${encodeURIComponent(eventId)}/report`, { signal }),
    enabled: Boolean(eventId),
    refetchInterval: 60_000,
  });
}

export type LedgerMovement = {
  id: string;
  publicId: string;
  status: string;
  channel: string;
  paymentMethod: string;
  gateway: string | null;
  buyerName: string;
  gross: number;
  serviceFees: number;
  commission: number;
  total: number;
  /** Lo devuelto; `total` ya es lo que queda pagado. */
  refunded: number;
  createdAt: string;
  event: { id: string; title: string; image: string | null };
  organization: { id: string; name: string; logoUrl: string | null };
};

/** Un evento dentro de la cuenta de su cliente. No lleva saldo: los pagos se registran por cliente. */
export type LedgerEvent = {
  eventId: string;
  title: string;
  image: string | null;
  startsAt: string;
  timezone: string;
  orders: number;
  gross: number;
  serviceFees: number;
  commission: number;
  total: number;
  margin: number;
  /** Lo que le toca al cliente: boletos menos comisión. */
  net: number;
  refunds: number;
  refundCount: number;
};

export type LedgerClient = {
  organizationId: string;
  name: string;
  logoUrl: string | null;
  orders: number;
  gross: number;
  serviceFees: number;
  commission: number;
  total: number;
  margin: number;
  net: number;
  refunds: number;
  refundCount: number;
  paid: number;
  inFlight: number;
  balance: number;
  events: LedgerEvent[];
};

export type PlatformLedger = {
  range: { from: string; to: string };
  scope: {
    organization: { id: string; name: string; logoUrl: string | null } | null;
    event: { id: string; title: string; image: string | null } | null;
  };
  totals: {
    orders: number;
    collected: number;
    gross: number;
    serviceFees: number;
    commission: number;
    margin: number;
    net: number;
    owedToClients: number;
    refunds: number;
    refundCount: number;
  };
  clients: LedgerClient[];
  movements: LedgerMovement[];
};

/** `days: 0` = desde siempre. Con `organizationId` o `eventId`, solo ese cliente o ese evento. */
export function usePlatformLedger(
  { days, organizationId, eventId }: { days: number; organizationId?: string; eventId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.orders.ledger({ days, organizationId, eventId }),
    queryFn: ({ signal }) => {
      const from = days === 0 ? '2020-01-01T00:00:00.000Z' : new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      const params = new URLSearchParams({ from, limit: '80' });
      if (organizationId) params.set('organizationId', organizationId);
      if (eventId) params.set('eventId', eventId);
      return http<PlatformLedger>(`/admin/platform/ledger?${params}`, { signal });
    },
    enabled,
  });
}
