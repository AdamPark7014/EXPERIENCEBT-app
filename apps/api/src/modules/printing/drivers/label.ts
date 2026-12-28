import type { PrintLine } from '../print-document';
import type { PrinterProfile } from '../printer-profiles';
import { qrCell, qrMatrix } from './qr';

/** Las de etiquetas no van renglón por renglón: cada cosa lleva su posición en puntos y el alto se dice antes. */
export type LabelItem =
  | { type: 'text'; x: number; y: number; text: string; bold: boolean; scale: 1 | 2 }
  | { type: 'rule'; y: number }
  | { type: 'qr'; x: number; y: number; data: string; cell: number };

export type Label = { height: number; items: LabelItem[] };

const LINE_HEIGHT = 28;

export function toLabels(lines: PrintLine[], profile: PrinterProfile): Label[] {
  const charWidth = Math.floor(profile.dots / profile.columns);
  const labels: Label[] = [];
  let items: LabelItem[] = [];
  let y = LINE_HEIGHT;
  const finish = () => {
    if (items.length) labels.push({ height: y + LINE_HEIGHT, items });
    items = [];
    y = LINE_HEIGHT;
  };
  for (const line of lines) {
    switch (line.type) {
      case 'line': {
        const width = line.text.length * charWidth * line.scale;
        const x = line.align === 'center' ? Math.max(Math.floor((profile.dots - width) / 2), 0) : 0;
        items.push({ type: 'text', x, y, text: line.text, bold: line.bold, scale: line.scale });
        y += LINE_HEIGHT * line.scale;
        break;
      }
      case 'rule':
        items.push({ type: 'rule', y: y + 8 });
        y += LINE_HEIGHT;
        break;
      case 'space':
        y += LINE_HEIGHT;
        break;
      case 'qr': {
        const { size } = qrMatrix(line.data);
        const cell = qrCell(size, profile.dots, 10);
        items.push({ type: 'qr', x: Math.floor((profile.dots - size * cell) / 2), y: y + 12, data: line.data, cell });
        y += size * cell + LINE_HEIGHT + 12;
        break;
      }
      case 'cut':
        finish();
        break;
    }
  }
  finish();
  return labels;
}
