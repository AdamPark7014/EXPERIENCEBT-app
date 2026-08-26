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

/** Sanitized cartel filename (legacy: `backend/GALA DE ESTELLAS.png`). */
export const BADGE_CARTEL_FILENAME = 'gala-de-estrellas.png';

function dataUrlToBuffer(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Buffer.from(b64, 'base64');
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
      color: { dark: '#111111', light: '#FFFFFF' },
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
   * PDF gafete (cartel + name + QR). Used as optional Brevo attachment;
   * HTML email stays primary. Cartel path mirrors legacy Flask
   * `backend/GALA DE ESTELLAS.png`.
   */
  async generateSimplePdf(
    input: BadgeInput,
    preview?: BadgePreview,
  ): Promise<Buffer> {
    const badge = preview ?? (await this.generatePreview(input));
    const qrPng = dataUrlToBuffer(badge.qrDataUrl);
    const subtitle = [badge.cargo, badge.empresa].filter(Boolean).join(' · ');
    const cartelPath = resolveBadgeAssetPath(BADGE_CARTEL_FILENAME);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: [420, 560],
        margin: 40,
        info: { Title: `Gafete — ${badge.nombre}`, Author: 'GABOR' },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      let cursorY = 36;
      let drewCartel = false;

      if (cartelPath) {
        try {
          const cartelWidth = 340;
          const cartelHeight = 242; // ~legacy aspect (2321×1654)
          const cartelX = (doc.page.width - cartelWidth) / 2;
          doc.image(cartelPath, cartelX, cursorY, {
            fit: [cartelWidth, cartelHeight],
            align: 'center',
            valign: 'center',
          });
          cursorY += cartelHeight + 16;
          drewCartel = true;
        } catch {
          // Fall through to text brand if cartel cannot be embedded.
        }
      }

      if (!drewCartel) {
        doc
          .fillColor('#111111')
          .font('Helvetica-Bold')
          .fontSize(22)
          .text('GABOR', 40, cursorY, {
            align: 'center',
            width: doc.page.width - 80,
          });
        cursorY = doc.y + 8;
      }

      doc
        .fillColor(badge.color)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(String(badge.kind).toUpperCase(), 40, cursorY, {
          align: 'center',
          width: doc.page.width - 80,
        });

      cursorY = doc.y + 12;
      doc
        .fillColor('#111111')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text(badge.nombre, 40, cursorY, {
          align: 'center',
          width: doc.page.width - 80,
        });

      if (subtitle) {
        doc.moveDown(0.35);
        doc
          .fillColor('#555555')
          .font('Helvetica')
          .fontSize(11)
          .text(subtitle, { align: 'center' });
      }

      doc.moveDown(0.8);
      const qrSize = drewCartel ? 140 : 180;
      const qrX = (doc.page.width - qrSize) / 2;
      const maxQrY = doc.page.height - 56 - qrSize;
      const qrY = Math.min(doc.y, maxQrY);
      doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });

      doc
        .fillColor('#777777')
        .font('Helvetica')
        .fontSize(9)
        .text(`Folio: ${input.uuid}`, 40, doc.page.height - 48, {
          width: doc.page.width - 80,
          align: 'center',
        });

      doc.end();
    });
  }

  /** Simple SVG badge card (text + QR image). */
  buildSvg(meta: BadgePreview): string {
    const escape = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const subtitle = [meta.cargo, meta.empresa].filter(Boolean).join(' · ');

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260" viewBox="0 0 420 260">
  <rect width="420" height="260" rx="16" fill="#ffffff" stroke="${meta.color}" stroke-width="4"/>
  <rect x="0" y="0" width="12" height="260" fill="${meta.color}"/>
  <text x="36" y="48" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#111">${escape(meta.nombre)}</text>
  ${
    subtitle
      ? `<text x="36" y="78" font-family="Arial, sans-serif" font-size="14" fill="#555">${escape(subtitle)}</text>`
      : ''
  }
  <text x="36" y="108" font-family="Arial, sans-serif" font-size="12" fill="${meta.color}" font-weight="600">${escape(String(meta.kind).toUpperCase())}</text>
  <image href="${meta.qrDataUrl}" x="250" y="40" width="140" height="140"/>
  <text x="36" y="230" font-family="Arial, sans-serif" font-size="11" fill="#777">GABOR · Boleto digital</text>
</svg>`;
  }
}
