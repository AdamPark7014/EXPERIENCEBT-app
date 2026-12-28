import type { PrintLine } from '../print-document';
import type { PrinterProfile } from '../printer-profiles';
import { encodeText } from './encoding';
import { qrCell, qrMatrix } from './qr';

const ESC = 0x1b;
const GS = 0x1d;
const CODE_PAGE = { cp1252: 32, cp850: 4, ascii: 0 } as const;

/** Star Line Mode: las Star que no están en emulación ESC/POS. */
export function encodeStar(lines: PrintLine[], profile: PrinterProfile): Buffer {
  const out: Buffer[] = [];
  const raw = (...bytes: number[]) => out.push(Buffer.from(bytes));
  const align = (value: 'left' | 'center') => raw(ESC, GS, 0x61, value === 'center' ? 1 : 0);
  const style = (bold: boolean, scale: 1 | 2) =>
    raw(ESC, bold ? 0x45 : 0x46, ESC, 0x69, scale - 1, scale - 1);

  raw(ESC, 0x40, ESC, GS, 0x74, CODE_PAGE[profile.encoding]);
  for (const line of lines) {
    switch (line.type) {
      case 'line':
        align(line.align);
        style(line.bold, line.scale);
        out.push(encodeText(line.text, profile.encoding));
        raw(0x0a);
        break;
      case 'rule':
        align('left');
        style(false, 1);
        out.push(Buffer.from('-'.repeat(profile.columns)));
        raw(0x0a);
        break;
      case 'space':
        style(false, 1);
        raw(0x0a);
        break;
      case 'qr': {
        const payload = Buffer.from(line.data, 'latin1');
        const y = [ESC, GS, 0x79];
        align('center');
        raw(...y, 0x53, 0x30, 2); // modelo 2
        raw(...y, 0x53, 0x31, 1); // corrección M
        raw(...y, 0x53, 0x32, qrCell(qrMatrix(line.data).size, profile.dots, 8));
        raw(...y, 0x44, 0x31, 0, payload.length & 0xff, payload.length >> 8);
        out.push(payload);
        raw(...y, 0x50, 0x0a);
        break;
      }
      case 'cut':
        if (profile.cutter) raw(ESC, 0x64, 3);
        else raw(ESC, 0x61, 4);
        break;
    }
  }
  return Buffer.concat(out);
}
