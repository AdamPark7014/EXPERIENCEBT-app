import { Injectable } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';

export type BadgeKind = 'empresa' | 'estudiante' | 'elisa' | string;

export interface BadgeInput {
  kind: BadgeKind;
  nombre: string;
  empresa?: string | null;
  cargo?: string | null;
  uuid: string;
  qrPayload?: string | null;
}

export interface BadgePreview {
  kind: BadgeKind;
  nombre: string;
  empresa?: string;
  cargo?: string;
  qrDataUrl: string;
  color: string;
  svg?: string;
}

const BADGE_COLORS = {
  empresa: '#E91E8C',
  estudiante: '#1E6AE9',
} as const;

/**
 * Print stock: "5 de ancho × 8 de largo" → **5 in wide × 8 in tall** (portrait).
 * PDFKit points @ 72 dpi → `[360, 576]`. Same face as boleto TicketPdfService.
 */
export const BADGE_FACE_WIDTH_IN = 5;
export const BADGE_FACE_HEIGHT_IN = 8;
const PT = 72;
const BADGE_PAGE_SIZE: [number, number] = [
  BADGE_FACE_WIDTH_IN * PT,
  BADGE_FACE_HEIGHT_IN * PT,
];
const BADGE_MARGIN = 28;
/** Centered QR — scannable, fits one face with large nombre (~1.8"). */
const BADGE_QR_SIZE = 130;

/** Print chrome: negro / plata — kind color stays for screen/email only. */
const INK = '#0a0a0a';
const MUTED = '#3d3d3d';
const PLATA = '#8a8a8a';

/** Sanitized cartel filename (legacy: `backend/GALA DE ESTELLAS.png`). */
export const BADGE_CARTEL_FILENAME = 'gala-de-estrellas.png';

function dataUrlToBuffer(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Buffer.from(b64, 'base64');
}

/** Truncate to a single line that fits `maxWidth` (PDFKit ellipsis). */
function ellipsizeLine(
  doc: InstanceType<typeof PDFDocument>,
  text: string,
  maxWidth: number,
): string {
  const raw = text.trim().replace(/\s+/g, ' ');
  if (!raw || doc.widthOfString(raw) <= maxWidth) return raw;
  const ell = '…';
  let lo = 0;
  let hi = raw.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${raw.slice(0, mid).trimEnd()}${ell}`;
    if (doc.widthOfString(candidate) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? ell : `${raw.slice(0, lo).trimEnd()}${ell}`;
}

/**
 * Resolve badge static assets shipped under `apps/api/assets/badges/`.
 * Tries dist-adjacent, cwd, and monorepo-root layouts (local + Docker).
 */
export function resolveBadgeAssetPath(filename: string): string | null {
  const candidates = [
    join(__dirname, '..', 'assets', 'badges', filename),
    join(__dirname, '..', '..', 'assets', 'badges', filename),
    join(process.cwd(), 'assets', 'badges', filename),
    join(process.cwd(), 'apps', 'api', 'assets', 'badges', filename),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

@Injectable()
export class BadgeService {
  colorForKind(kind: BadgeKind): string {
    return kind === 'estudiante'
      ? BADGE_COLORS.estudiante
      : BADGE_COLORS.empresa;
  }

  /**
   * Generates a conceptual PNG-style badge preview via QR data URL + optional SVG card.
   * HTML email remains the primary delivery; PDF is an optional attachment.
   */
  async generatePreview(input: BadgeInput): Promise<BadgePreview> {
    const payload = input.qrPayload?.trim() || input.uuid;
    const qrDataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 280,
      color: { dark: INK, light: '#FFFFFF' },
    });

    const color = this.colorForKind(input.kind);
    const preview: BadgePreview = {
      kind: input.kind,
      nombre: input.nombre,
      qrDataUrl,
      color,
    };

    if (input.empresa) preview.empresa = input.empresa;
    if (input.cargo) preview.cargo = input.cargo;

    preview.svg = this.buildSvg(preview);
    return preview;
  }

  /**
   * PDF gafete one face on 5×8 stock. Used as optional Brevo attachment;
   * HTML email stays primary. Brand/folio secondary; nombre + QR dominate.
   * Large cartel is skipped so the face never clips.
   */
  async generateSimplePdf(
    input: BadgeInput,
    preview?: BadgePreview,
  ): Promise<Buffer> {
    const badge = preview ?? (await this.generatePreview(input));
    const qrPng = dataUrlToBuffer(badge.qrDataUrl);
    const subtitle = [badge.cargo, badge.empresa].filter(Boolean).join(' · ');
    const contentW = BADGE_PAGE_SIZE[0] - BADGE_MARGIN * 2;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: BADGE_PAGE_SIZE,
        margin: BADGE_MARGIN,
        info: { Title: `Gafete — ${badge.nombre}`, Author: 'GABOR' },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Outer plata rule
      doc
        .strokeColor(PLATA)
        .lineWidth(1)
        .rect(
          BADGE_MARGIN * 0.45,
          BADGE_MARGIN * 0.45,
          BADGE_PAGE_SIZE[0] - BADGE_MARGIN * 0.9,
          BADGE_PAGE_SIZE[1] - BADGE_MARGIN * 0.9,
        )
        .stroke();

      let y = BADGE_MARGIN;

      // Brand — secondary
      doc
        .fillColor(INK)
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('GABOR', BADGE_MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 2;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(PLATA)
        .text(String(badge.kind).toUpperCase(), BADGE_MARGIN, y, {
          width: contentW,
          align: 'center',
        });
      y = doc.y + 10;

      doc
        .strokeColor(PLATA)
        .lineWidth(0.75)
        .moveTo(BADGE_MARGIN, y)
        .lineTo(BADGE_MARGIN + contentW, y)
        .stroke();
      y += 16;

      // Nombre — primary, large, truncated (max ~2 lines)
      doc.font('Helvetica').fontSize(8).fillColor(PLATA);
      doc.text('NOMBRE', BADGE_MARGIN, y, { width: contentW, align: 'center' });
      y = doc.y + 4;
      const nameSize = 26;
      const nameMaxH = nameSize * 2.35;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(nameSize);
      doc.text(badge.nombre.trim() || '—', BADGE_MARGIN, y, {
        width: contentW,
        align: 'center',
        height: nameMaxH,
        ellipsis: true,
        lineGap: 2,
      });
      y = Math.min(doc.y, y + nameMaxH) + 8;

      if (subtitle) {
        doc.font('Helvetica').fontSize(10).fillColor(MUTED);
        const line = ellipsizeLine(doc, subtitle, contentW);
        doc.text(line, BADGE_MARGIN, y, { width: contentW, align: 'center' });
        y = doc.y + 12;
      } else {
        y += 6;
      }

      // QR centered — reserve footer band so nothing clips
      const footerBand = 52;
      const qrSize = BADGE_QR_SIZE;
      const maxQrY = BADGE_PAGE_SIZE[1] - BADGE_MARGIN - footerBand - qrSize;
      const qrY = Math.min(Math.max(y, BADGE_MARGIN + 120), maxQrY);
      const qrX = BADGE_MARGIN + (contentW - qrSize) / 2;
      doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });

      // Folio — secondary, pinned bottom
      const folioY = BADGE_PAGE_SIZE[1] - BADGE_MARGIN - 28;
      doc
        .strokeColor(PLATA)
        .lineWidth(0.75)
        .moveTo(BADGE_MARGIN, folioY)
        .lineTo(BADGE_MARGIN + contentW, folioY)
        .stroke();
      doc
        .fillColor(PLATA)
        .font('Helvetica')
        .fontSize(8)
        .text(`Folio: ${input.uuid}`, BADGE_MARGIN, folioY + 8, {
          width: contentW,
          align: 'center',
          height: 14,
          ellipsis: true,
        });

      doc.end();
    });
  }

  /** SVG preview of the 5×8 face (screen/email); chrome B/N/plata. */
  buildSvg(meta: BadgePreview): string {
    const escape = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const subtitle = [meta.cargo, meta.empresa].filter(Boolean).join(' · ');
    const rawNombre = (meta.nombre.trim() || '—').replace(/\s+/g, ' ');
    const nombreDisplay =
      rawNombre.length > 28 ? `${rawNombre.slice(0, 27)}…` : rawNombre;
    const subtitleDisplay =
      subtitle && subtitle.length > 42 ? `${subtitle.slice(0, 41)}…` : subtitle;
    const nombre = escape(nombreDisplay);
    const kind = escape(String(meta.kind).toUpperCase());
    const w = BADGE_PAGE_SIZE[0];
    const h = BADGE_PAGE_SIZE[1];
    const qr = BADGE_QR_SIZE;
    const qrX = (w - qr) / 2;
    const qrY = 250;

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#ffffff" stroke="${PLATA}" stroke-width="2"/>
  <text x="${w / 2}" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="${INK}">GABOR</text>
  <text x="${w / 2}" y="66" text-anchor="middle" font-family="Arial, sans-serif" font-size="8" letter-spacing="1.2" fill="${PLATA}">${kind}</text>
  <line x1="28" y1="78" x2="${w - 28}" y2="78" stroke="${PLATA}" stroke-width="0.75"/>
  <text x="${w / 2}" y="100" text-anchor="middle" font-family="Arial, sans-serif" font-size="8" fill="${PLATA}">NOMBRE</text>
  <text x="${w / 2}" y="132" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="${INK}">${nombre}</text>
  ${
    subtitleDisplay
      ? `<text x="${w / 2}" y="168" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="${MUTED}">${escape(subtitleDisplay)}</text>`
      : ''
  }
  <image href="${meta.qrDataUrl}" x="${qrX}" y="${qrY}" width="${qr}" height="${qr}"/>
  <line x1="28" y1="${h - 44}" x2="${w - 28}" y2="${h - 44}" stroke="${PLATA}" stroke-width="0.75"/>
  <text x="${w / 2}" y="${h - 26}" text-anchor="middle" font-family="Arial, sans-serif" font-size="8" fill="${PLATA}">GABOR · Gafete 5×8</text>
</svg>`;
  }
}
