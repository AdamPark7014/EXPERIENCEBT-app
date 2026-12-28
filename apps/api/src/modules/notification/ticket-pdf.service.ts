import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveSurfaceBrand } from '@boletera/shared';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

/**
 * Professional ticket face stock.
 *
 * Choice: "8 de largo × 5 de ancho" → **5 in wide × 8 in tall** (portrait).
 * Matches common 5×8 card / half-letter stock; QR + name fit one face without clipping.
 * Thermal Epson 80 mm remains a separate path (taquilla ESC/POS).
 */
export const TICKET_FACE_WIDTH_IN = 5;
export const TICKET_FACE_HEIGHT_IN = 8;

const PT = 72;
const PAGE_SIZE: [number, number] = [TICKET_FACE_WIDTH_IN * PT, TICKET_FACE_HEIGHT_IN * PT];
const MARGIN = 26;

/** Print chrome: negro / plata — never Pumpkin orange. */
const INK = '#0a0a0a';
const MUTED = '#3d3d3d';
const PLATA = '#8a8a8a';

export type TicketPdfRow = {
  id: string;
  code: string;
  section?: string | null;
  row?: string | null;
  seatNumber?: string | null;
};

export type TicketPdfBuildOpts = {
  eventTitle: string;
  publicId: string;
  buyerName: string;
  eventId: string;
  tickets: TicketPdfRow[];
  /** Organization / tenant slug → surface-brand printHeader. */
  tenantSlug?: string | null;
  startsAt?: string | Date | null;
  endsAt?: string | Date | null;
  /** Zona del evento: el servidor corre en UTC y sin ella el boleto diría otra hora. */
  timezone?: string | null;
  venueLabel?: string | null;
  hoursLabel?: string | null;
};

@Injectable()
export class TicketPdfService {
  constructor(private readonly config: ConfigService) {}

  private resolveSlug(explicit?: string | null): string | null {
    const fromOpts = explicit?.trim();
    if (fromOpts) return fromOpts;
    return (this.config.get<string>('DEMO_TENANT_SLUG') ?? '').trim() || null;
  }

  formatSlot(
    startsAt?: string | Date | null,
    endsAt?: string | Date | null,
    hoursLabel?: string | null,
    timezone?: string | null,
  ): string {
    const timeZone = timezone || 'America/Mexico_City';
    if (hoursLabel?.trim()) return hoursLabel.trim();
    if (!startsAt) return 'Horario por confirmar';
    const start = startsAt instanceof Date ? startsAt : new Date(startsAt);
    if (Number.isNaN(start.getTime())) return 'Horario por confirmar';
    const datePart = start.toLocaleDateString('es-MX', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone,
    });
    const t0 = start.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone });
    if (!endsAt) return `${datePart} · ${t0}`;
    const end = endsAt instanceof Date ? endsAt : new Date(endsAt);
    if (Number.isNaN(end.getTime())) return `${datePart} · ${t0}`;
    const t1 = end.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone });
    return `${datePart} · ${t0} – ${t1}`;
  }

  async buildPdfBuffer(opts: TicketPdfBuildOpts): Promise<Buffer> {
    const brand = resolveSurfaceBrand(this.resolveSlug(opts.tenantSlug));
    const slot = this.formatSlot(opts.startsAt, opts.endsAt, opts.hoursLabel, opts.timezone);
    const venue = (opts.venueLabel ?? '').trim();
    const buyer = (opts.buyerName || 'Titular').trim();
    const contentW = PAGE_SIZE[0] - MARGIN * 2;

    const doc = new PDFDocument({
      size: PAGE_SIZE,
      margin: MARGIN,
      autoFirstPage: false,
      info: {
        Title: `Boletos ${opts.publicId}`,
        Author: brand.printHeader,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    const total = opts.tickets.length || 1;
    const rows = opts.tickets.length ? opts.tickets : [];

    for (let i = 0; i < rows.length; i++) {
      const t = rows[i];
      const seatLabel = [t.section, t.row, t.seatNumber].filter(Boolean).join(' · ') || 'General';
      const qrPayload = t.code;
      const nOfM = `${i + 1}/${total}`;

      doc.addPage({ size: PAGE_SIZE, margin: MARGIN });

      // Outer plata rule
      doc
        .strokeColor(PLATA)
        .lineWidth(1)
        .rect(MARGIN * 0.45, MARGIN * 0.45, PAGE_SIZE[0] - MARGIN * 0.9, PAGE_SIZE[1] - MARGIN * 0.9)
        .stroke();

      let y = MARGIN;

      // Wordmark
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(18);
      doc.text(brand.printHeader, MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 2;
      doc.font('Helvetica').fontSize(8).fillColor(PLATA);
      doc.text(brand.printTagline, MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 8;

      this.drawRule(doc, MARGIN, y, contentW);
      y += 12;

      // Event + slot
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11);
      doc.text(opts.eventTitle, MARGIN, y, { width: contentW, align: 'center', lineGap: 2 });
      y = doc.y + 6;
      doc.font('Helvetica').fontSize(10).fillColor(MUTED);
      doc.text(slot, MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 4;
      if (venue) {
        doc.fontSize(9).fillColor(MUTED);
        doc.text(venue, MARGIN, y, { width: contentW, align: 'center' });
        y = doc.y + 4;
      }

      y += 6;
      this.drawRule(doc, MARGIN, y, contentW);
      y += 14;

      // QR — large enough to scan (~2.35")
      const qrSize = 170;
      const qrDataUrl = await QRCode.toDataURL(qrPayload, {
        width: 280,
        margin: 1,
        color: { dark: INK, light: '#ffffff' },
        errorCorrectionLevel: 'M',
      });
      const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, '');
      const qrX = MARGIN + (contentW - qrSize) / 2;
      doc.image(Buffer.from(base64, 'base64'), qrX, y, { width: qrSize, height: qrSize });
      y += qrSize + 8;

      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11);
      doc.text(t.code, MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 2;
      doc.font('Helvetica').fontSize(8).fillColor(PLATA);
      doc.text('Presenta este código en la entrada', MARGIN, y, {
        width: contentW,
        align: 'center',
      });
      y = doc.y + 12;

      this.drawRule(doc, MARGIN, y, contentW);
      y += 14;

      // Attendee name — primary readable field
      doc.font('Helvetica').fontSize(8).fillColor(PLATA);
      doc.text('NOMBRE', MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 2;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(16);
      doc.text(buyer, MARGIN, y, { width: contentW, align: 'center', lineGap: 1 });
      y = doc.y + 10;

      doc.font('Helvetica').fontSize(9).fillColor(MUTED);
      doc.text(`Acceso: ${seatLabel}`, MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 3;
      doc.text(`Localizador ${opts.publicId} · Boleto ${nOfM}`, MARGIN, y, {
        width: contentW,
        align: 'center',
      });

      // Footer pinned near bottom
      const footerY = PAGE_SIZE[1] - MARGIN - 28;
      this.drawRule(doc, MARGIN, footerY, contentW);
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor(PLATA)
        .text('Conserva este boleto. Reingreso solo con salida registrada.', MARGIN, footerY + 8, {
          width: contentW,
          align: 'center',
        });
    }

    if (!rows.length) {
      doc.addPage({ size: PAGE_SIZE, margin: MARGIN });
      doc.fontSize(12).fillColor(INK).text('Sin boletos', { align: 'center' });
    }

    doc.end();
    return done;
  }

  private drawRule(doc: InstanceType<typeof PDFDocument>, x: number, y: number, w: number) {
    doc
      .strokeColor(PLATA)
      .lineWidth(0.75)
      .moveTo(x, y)
      .lineTo(x + w, y)
      .stroke();
  }
}
