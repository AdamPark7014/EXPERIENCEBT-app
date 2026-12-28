import type { PrintLine } from '../print-document';
import type { PrinterProfile } from '../printer-profiles';
import { encodeText } from './encoding';
import { qrCell, qrMatrix } from './qr';

const ESC = 0x1b;
const GS = 0x1d;
const CODE_PAGE = { cp1252: 16, cp850: 2, ascii: 0 } as const;

/** ESC/POS: Epson y la gran mayoría de las térmicas de recibos. */
export function encodeEscPos(lines: PrintLine[], profile: PrinterProfile): Buffer {
  const out: Buffer[] = [];
  const raw = (...bytes: number[]) => out.push(Buffer.from(bytes));
  const align = (value: 'left' | 'center') => raw(ESC, 0x61, value === 'center' ? 1 : 0);

  raw(ESC, 0x40, ESC, 0x74, CODE_PAGE[profile.encoding]);
  for (const line of lines) {
    switch (line.type) {
      case 'line':
        align(line.align);
        raw(ESC, 0x45, line.bold ? 1 : 0, GS, 0x21, line.scale === 2 ? 0x11 : 0x00);
        out.push(encodeText(line.text, profile.encoding));
        raw(0x0a);
        break;
      case 'rule':
        raw(ESC, 0x45, 0, GS, 0x21, 0);
        align('left');
        out.push(Buffer.from('-'.repeat(profile.columns)));
        raw(0x0a);
        break;
      case 'space':
        raw(GS, 0x21, 0, 0x0a);
        break;
      case 'qr':
        align('center');
        out.push(profile.qr === 'native' ? nativeQr(line.data, profile) : imageQr(line.data, profile));
        raw(0x0a);
        break;
      case 'cut':
        // GS V 66: avanza hasta la cuchilla y corta. Sin cuchilla, espacio para arrancar.
        if (profile.cutter) raw(GS, 0x56, 66, 0);
        else raw(ESC, 0x64, 4);
        break;
    }
  }
  return Buffer.concat(out);
}

function nativeQr(data: string, profile: PrinterProfile): Buffer {
  const payload = Buffer.from(data, 'latin1');
  const length = payload.length + 3;
  const fn = (...bytes: number[]) => [GS, 0x28, 0x6b, ...bytes];
  return Buffer.concat([
    Buffer.from([
      ...fn(4, 0, 0x31, 0x41, 0x32, 0), // modelo 2
      ...fn(3, 0, 0x31, 0x43, qrCell(qrMatrix(data).size, profile.dots, 12)),
      ...fn(3, 0, 0x31, 0x45, 0x31), // corrección M
      ...fn(length & 0xff, length >> 8, 0x31, 0x50, 0x30),
    ]),
    payload,
    Buffer.from(fn(3, 0, 0x31, 0x51, 0x30)),
  ]);
}

/** GS v 0: el QR como mapa de bits. */
function imageQr(data: string, profile: PrinterProfile): Buffer {
  const matrix = qrMatrix(data);
  const cell = qrCell(matrix.size, profile.dots, 12);
  const side = matrix.size * cell;
  const rowBytes = Math.ceil(side / 8);
  const bitmap = Buffer.alloc(rowBytes * side);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      if (matrix.isDark(Math.floor(y / cell), Math.floor(x / cell))) {
        bitmap[y * rowBytes + (x >> 3)]! |= 0x80 >> (x & 7);
      }
    }
  }
  return Buffer.concat([
    Buffer.from([GS, 0x76, 0x30, 0, rowBytes & 0xff, rowBytes >> 8, side & 0xff, side >> 8]),
    bitmap,
  ]);
}
