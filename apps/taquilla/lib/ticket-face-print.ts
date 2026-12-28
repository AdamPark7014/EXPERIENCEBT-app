/**
 * Professional ticket face for Chrome / system print dialog.
 *
 * Stock: **5 in wide × 8 in tall** (portrait). Same face as TicketPdfService.
 * Thermal Epson 80 mm stays on `ticket-print.ts` + ESC/POS.
 *
 * Print chrome is negro / plata from surface-brand `printHeader` — never Pumpkin orange.
 */

import { eventDate, eventTime, isEventMidnight } from './event-time';
import { marcaImpresa } from './surface-brand';
import type { PosReceipt } from './pos/types';

export const TICKET_FACE_WIDTH_IN = 5;
export const TICKET_FACE_HEIGHT_IN = 8;

export type TicketFaceInput = {
  printHeader: string;
  printTagline: string;
  eventTitle: string;
  slotLabel: string;
  venueLabel?: string | null;
  buyerName: string;
  ticketCode: string;
  seatInfo?: string | null;
  publicId: string;
  indexLabel: string;
  /** data:image/png;base64,… or omit for text-only code box */
  qrDataUrl?: string | null;
  reprint?: boolean;
};

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatFecha(startsAt?: string | null, endsAt?: string | null, timezone?: string | null): string {
  if (!startsAt) return 'Por confirmar';
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return 'Por confirmar';
  const opts: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  };
  const a = eventDate(start, timezone, opts);
  if (!endsAt) return a;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return a;
  const b = eventDate(end, timezone, opts);
  return a === b ? a : `${a} – ${b}`;
}

function formatHorario(
  startsAt?: string | null,
  endsAt?: string | null,
  hoursLabel?: string | null,
  timezone?: string | null,
): string {
  if (hoursLabel?.trim()) return hoursLabel.trim();
  if (!startsAt) return 'Consultar';
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return 'Consultar';
  const t0 = eventTime(start, timezone, '2-digit');
  if (!endsAt) return t0;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return t0;
  if (isEventMidnight(end, timezone)) return `${t0} – Medianoche`;
  const t1 = eventTime(end, timezone, '2-digit');
  return `${t0} – ${t1}`;
}

/** Shared CSS for screen preview + @page 5×8 print. */
export function ticketFaceStyles(): string {
  return `
@page {
  size: ${TICKET_FACE_WIDTH_IN}in ${TICKET_FACE_HEIGHT_IN}in;
  margin: 0;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #e8e8e8;
  color: #0a0a0a;
  font-family: "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
}
.sheet {
  width: ${TICKET_FACE_WIDTH_IN}in;
  height: ${TICKET_FACE_HEIGHT_IN}in;
  margin: 12px auto;
  padding: 0.38in 0.4in 0.32in;
  background: #fff;
  border: 1px solid #8a8a8a;
  display: flex;
  flex-direction: column;
  page-break-after: always;
  break-after: page;
}
.sheet:last-child { page-break-after: auto; break-after: auto; }
.wm {
  text-align: center;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  line-height: 1.15;
}
.tag {
  text-align: center;
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #8a8a8a;
  margin-top: 4px;
}
.rule {
  border: 0;
  border-top: 1px solid #8a8a8a;
  margin: 10px 0;
}
.event {
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
}
.slot {
  text-align: center;
  font-size: 12px;
  color: #3d3d3d;
  margin-top: 6px;
}
.venue {
  text-align: center;
  font-size: 10px;
  color: #555;
  margin-top: 4px;
}
.qr-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 8px 0;
}
.qr-wrap img {
  width: 2.35in;
  height: 2.35in;
  image-rendering: pixelated;
}
.qr-fallback {
  width: 2.35in;
  height: 2.35in;
  border: 2px solid #0a0a0a;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  padding: 12px;
  word-break: break-all;
}
.code {
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
  margin-top: 8px;
}
.hint {
  text-align: center;
  font-size: 9px;
  color: #8a8a8a;
  margin-top: 3px;
}
.name-label {
  text-align: center;
  font-size: 9px;
  letter-spacing: 0.12em;
  color: #8a8a8a;
  text-transform: uppercase;
}
.name {
  text-align: center;
  font-size: clamp(14px, 3.6vw, 20px);
  font-weight: 700;
  line-height: 1.2;
  margin-top: 2px;
  overflow-wrap: anywhere;
  word-break: break-word;
  max-height: 1.35in;
  overflow: hidden;
}
.meta {
  text-align: center;
  font-size: 11px;
  color: #3d3d3d;
  margin-top: 8px;
  margin-bottom: 8px; /* el localizador no toca la línea del pie */
}
.footer {
  text-align: center;
  font-size: 8px;
  color: #8a8a8a;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid #8a8a8a;
}
.reprint {
  text-align: center;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  margin-bottom: 6px;
}
@media print {
  html, body { background: #fff; }
  .sheet {
    margin: 0;
    border: 1px solid #8a8a8a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .no-print { display: none !important; }
}
`.trim();
}

export function renderTicketFaceHtml(face: TicketFaceInput): string {
  const qr = face.qrDataUrl
    ? `<img src="${esc(face.qrDataUrl)}" alt="QR ${esc(face.ticketCode)}" width="170" height="170" />`
    : `<div class="qr-fallback">${esc(face.ticketCode)}</div>`;

  return `
<article class="sheet">
  ${face.reprint ? '<div class="reprint">* REIMPRESIÓN *</div>' : ''}
  <div class="wm">${esc(face.printHeader)}</div>
  <div class="tag">${esc(face.printTagline)}</div>
  <hr class="rule" />
  <div class="event">${esc(face.eventTitle)}</div>
  <div class="slot">${esc(face.slotLabel)}</div>
  ${face.venueLabel ? `<div class="venue">${esc(face.venueLabel)}</div>` : ''}
  <div class="qr-wrap">
    ${qr}
    <div class="code">${esc(face.ticketCode)}</div>
    <div class="hint">Presenta este código en la entrada</div>
  </div>
  <hr class="rule" />
  <div class="name-label">Nombre</div>
  <div class="name">${esc(face.buyerName)}</div>
  <div class="meta">Acceso: ${esc(face.seatInfo || 'General')}</div>
  <div class="meta">Localizador ${esc(face.publicId)} · Boleto ${esc(face.indexLabel)}</div>
  <div class="footer">Conserva este boleto. Reingreso solo con salida registrada.</div>
</article>`.trim();
}

export function buildTicketFacesDocument(faces: TicketFaceInput[], title = 'Boletos'): string {
  const body = faces.map(renderTicketFaceHtml).join('\n');
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${ticketFaceStyles()}</style>
</head>
<body>
${body}
</body>
</html>`;
}

export async function facesFromReceipt(
  receipt: PosReceipt,
  opts: { reprint?: boolean; withQr?: boolean } = {},
): Promise<TicketFaceInput[]> {
  const brand = marcaImpresa();
  const fecha = formatFecha(receipt.eventStartsAt, receipt.eventEndsAt, receipt.eventTimezone);
  const horario = formatHorario(receipt.eventStartsAt, receipt.eventEndsAt, receipt.hoursLabel, receipt.eventTimezone);
  const slotLabel = `${fecha} · ${horario}`;
  const publicId = (receipt.localizador || receipt.publicId || receipt.receiptNumber || '—').trim();
  const buyer = (receipt.buyerName || 'Titular').trim();
  const total = receipt.ticketCodes.length;

  const faces: TicketFaceInput[] = [];
  for (let i = 0; i < receipt.ticketCodes.length; i++) {
    const ticket = receipt.ticketCodes[i]!;
    let qrDataUrl: string | null = null;
    if (opts.withQr !== false && typeof window !== 'undefined') {
      try {
        const QRCode = (await import('qrcode')).default;
        qrDataUrl = await QRCode.toDataURL(ticket.barcode, {
          width: 280,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0a0a0a', light: '#ffffff' },
        });
      } catch {
        qrDataUrl = null;
      }
    }
    faces.push({
      printHeader: brand.printHeader,
      printTagline: brand.printTagline,
      eventTitle: receipt.eventName,
      slotLabel,
      venueLabel: receipt.venueLabel,
      buyerName: buyer,
      ticketCode: ticket.barcode,
      seatInfo: ticket.seatInfo,
      publicId,
      indexLabel: `${i + 1}/${total}`,
      qrDataUrl,
      reprint: opts.reprint,
    });
  }
  return faces;
}

export type TicketFacePrintResult =
  | { ok: true }
  | { ok: false; error: string; code: 'POPUP_BLOCKED' | 'PRINT_WINDOW_FAILED' };

/**
 * Opens a print window sized for 5×8 face preview and triggers Chrome print dialog.
 * Smoke: Chrome → Destino = impresora o "Guardar como PDF" → papel personalizado 5×8 in
 * (o Letter + “Ajustar a página” apagado / márgenes ninguno).
 */
export async function printTicketFacesChrome(
  receipt: PosReceipt,
  opts: { reprint?: boolean } = {},
): Promise<TicketFacePrintResult> {
  if (typeof window === 'undefined') {
    return { ok: false, code: 'PRINT_WINDOW_FAILED', error: 'Esta pantalla no puede imprimir.' };
  }
  const faces = await facesFromReceipt(receipt, { reprint: opts.reprint, withQr: true });
  const html = buildTicketFacesDocument(faces, `Boletos ${receipt.publicId ?? ''}`.trim());

  let w: Window | null = null;
  try {
    w = window.open('', '_blank', 'width=420,height=720');
  } catch (cause) {
    return {
      ok: false,
      code: 'POPUP_BLOCKED',
      error: cause instanceof Error ? cause.message : 'No se pudo abrir la ventana de impresión',
    };
  }
  if (!w) {
    return {
      ok: false,
      code: 'POPUP_BLOCKED',
      error: 'El navegador bloqueó la ventana de impresión. Permítela en esta página.',
    };
  }
  try {
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    // Give QR/images a tick before print
    await new Promise((r) => setTimeout(r, 180));
    w.print();
    return { ok: true };
  } catch (cause) {
    try {
      w.close();
    } catch {
      // ignore
    }
    return {
      ok: false,
      code: 'PRINT_WINDOW_FAILED',
      error: cause instanceof Error ? cause.message : 'Error al imprimir boleto 5×8',
    };
  }
}

/** Inline preview HTML for embedding in taquilla Ajustes (iframe srcDoc). */
export async function buildPreviewSrcDoc(receipt: PosReceipt): Promise<string> {
  const faces = await facesFromReceipt(receipt, { reprint: true, withQr: true });
  return buildTicketFacesDocument(faces, 'Vista previa boleto 5×8');
}
