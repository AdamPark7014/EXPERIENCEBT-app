import { api } from './api';

/** Un abono a la venta: varias fechas en una sola compra (GET /season/online). */
export type Abono = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  seasonLabel: string;
  currency: string;
  /** Por persona, con el cargo por servicio incluido. */
  total: number;
  fees: number;
  /** Lo que costarían esas mismas fechas por separado. */
  regularTotal: number | null;
  soldOut: boolean;
  /** Por qué ya no se vende, si es el caso. */
  closedReason: string | null;
  maxQuantity: number;
  events: {
    id: string;
    title: string;
    slug: string;
    startsAt: string;
    endsAt: string | null;
    venue: { name: string; city: string | null } | null;
    ticket: string | null;
  }[];
};

/** Los abonos de la tienda. Si la consulta falla no se anuncia nada: nunca tira la página que los menciona. */
export const abonosALaVenta = (): Promise<Abono[]> => api<Abono[]>('/season/online').catch(() => []);

export const cuantasFechas = (abono: Pick<Abono, 'events'>): string =>
  abono.events.length === 1 ? '1 fecha' : `${abono.events.length} fechas`;
