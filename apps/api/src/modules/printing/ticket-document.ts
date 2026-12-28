import type { PrintBlock } from './print-document';
import type { PrinterProfile } from './printer-profiles';

export type TicketDocumentInput = {
  header: string;
  tagline?: string | null;
  eventTitle: string;
  startsAt: Date;
  endsAt?: Date | null;
  timezone: string;
  venue?: string | null;
  buyerName: string;
  localizador: string;
  reprint: boolean;
  tickets: Array<{
    code: string;
    offerName?: string | null;
    section?: string | null;
    row?: string | null;
    seatNumber?: string | null;
  }>;
  /** Comprobante de pago al final; se omite al reimprimir solo boletos. */
  payment?: { total: number; method: string } | null;
};

const PAYMENT: Record<string, string> = { CASH: 'Efectivo', CARD: 'Tarjeta', COMP: 'Cortesía' };

const money = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** «JUE 22 ABR 2027», armado por partes: el texto corrido de `es-MX` cambia entre versiones de Node. */
const day = (date: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('es-MX', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).formatToParts(date);
  return (['weekday', 'day', 'month', 'year'] as const)
    .map((type) => parts.find((part) => part.type === type)!.value.replace('.', ''))
    .join(' ')
    .toUpperCase();
};

/** «21:00». En 24 horas para que no dependa de cómo escriba «p. m.» cada versión de Node. */
const hour = (date: Date, timeZone: string) =>
  date.toLocaleTimeString('es-MX', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function when(input: TicketDocumentInput): string[] {
  const { startsAt, endsAt, timezone } = input;
  const start = day(startsAt, timezone);
  // Una feria de varias semanas dice sus dos fechas; una función que acaba de madrugada, solo la suya.
  const long = endsAt && endsAt.getTime() - startsAt.getTime() > 24 * 3600 * 1000;
  return long ? [`DEL ${start}`, `AL ${day(endsAt, timezone)}`] : [start, `${hour(startsAt, timezone)} HORAS`];
}

/** Un boleto por persona, cada uno con su corte. */
export function buildTicketDocument(input: TicketDocumentInput): PrintBlock[] {
  const total = input.tickets.length;
  const blocks = input.tickets.flatMap((ticket, index): PrintBlock[] => {
    const seat = [ticket.row && `FILA ${ticket.row}`, ticket.seatNumber && `ASIENTO ${ticket.seatNumber}`].filter(
      Boolean,
    );
    return [
      ...(input.reprint
        ? [{ type: 'text', text: '* REIMPRESIÓN *', align: 'center', bold: true } as const]
        : []),
      { type: 'text', text: input.header, align: 'center', bold: true, scale: 2 },
      ...(input.tagline ? [{ type: 'text', text: input.tagline, align: 'center' } as const] : []),
      { type: 'rule' },
      { type: 'text', text: input.eventTitle, align: 'center', bold: true },
      ...when(input).map((text): PrintBlock => ({ type: 'text', text, align: 'center', bold: true })),
      ...(input.venue ? [{ type: 'text', text: input.venue, align: 'center' } as const] : []),
      { type: 'rule' },
      {
        type: 'text',
        text: (ticket.section || ticket.offerName || 'General').toUpperCase(),
        align: 'center',
        bold: true,
        scale: 2,
      },
      ...(seat.length ? [{ type: 'text', text: seat.join(' · '), align: 'center', bold: true } as const] : []),
      { type: 'space' },
      { type: 'qr', data: ticket.code },
      { type: 'text', text: ticket.code, align: 'center', bold: true },
      { type: 'text', text: 'Presenta este código en la entrada', align: 'center' },
      { type: 'rule' },
      { type: 'row', left: 'Nombre', right: input.buyerName },
      { type: 'row', left: 'Localizador', right: input.localizador },
      { type: 'row', left: 'Boleto', right: `${index + 1} de ${total}` },
      { type: 'cut' },
    ];
  });
  if (!input.payment) return blocks;
  return [
    ...blocks,
    { type: 'text', text: 'COMPROBANTE DE COMPRA', align: 'center', bold: true },
    { type: 'text', text: input.eventTitle, align: 'center' },
    { type: 'rule' },
    { type: 'row', left: 'Localizador', right: input.localizador },
    { type: 'row', left: 'Boletos', right: String(total) },
    { type: 'row', left: 'Pago', right: PAYMENT[input.payment.method] ?? input.payment.method },
    { type: 'row', left: 'TOTAL', right: money(input.payment.total), bold: true },
    { type: 'cut' },
  ];
}

/** Hoja de prueba: ancho, acentos, QR y corte, sin tocar ninguna compra. */
export function buildTestDocument(profile: PrinterProfile): PrintBlock[] {
  return [
    { type: 'text', text: 'Prueba', align: 'center', bold: true, scale: 2 },
    { type: 'text', text: 'NO ES UN BOLETO', align: 'center', bold: true },
    { type: 'rule' },
    { type: 'row', left: 'Impresora', right: profile.name },
    { type: 'row', left: 'Papel', right: `${profile.paperMm} mm` },
    { type: 'row', left: 'Acentos', right: 'áéíóú ñÑ ¿? ¡!' },
    { type: 'rule' },
    { type: 'qr', data: 'EXPERIENCEBT-PRUEBA' },
    { type: 'text', text: 'Si se lee el código y las líneas llegan a los dos lados, quedó lista.', align: 'center' },
    { type: 'cut' },
  ];
}
