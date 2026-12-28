import type { PrintLine } from '../print-document';
import type { PrinterProfile } from '../printer-profiles';
import { encodeText } from './encoding';
import { toLabels } from './label';

const DOTS_PER_MM = 8;
const CODE_PAGE = { cp1252: '1252', cp850: '850', ascii: '437' } as const;

const quoted = (text: string) => `"${text.replace(/"/g, '\\["]')}"`;

/** TSPL (TSC, Xprinter de etiquetas, Rongta). Letra 2: 12 puntos por carácter. */
export function encodeTspl(lines: PrintLine[], profile: PrinterProfile): Buffer {
  const out: string[] = [];
  for (const { height, items } of toLabels(lines, profile)) {
    out.push(
      `SIZE ${profile.dots / DOTS_PER_MM} mm,${Math.ceil(height / DOTS_PER_MM)} mm`,
      'GAP 0 mm,0 mm',
      `SET CUTTER ${profile.cutter ? '1' : 'OFF'}`,
      `CODEPAGE ${CODE_PAGE[profile.encoding]}`,
      'CLS',
    );
    for (const item of items) {
      if (item.type === 'rule') out.push(`BAR 0,${item.y},${profile.dots},2`);
      else if (item.type === 'qr') out.push(`QRCODE ${item.x},${item.y},M,${item.cell},A,0,${quoted(item.data)}`);
      else {
        const rest = `"2",0,${item.scale},${item.scale},${quoted(item.text)}`;
        out.push(`TEXT ${item.x},${item.y},${rest}`);
        if (item.bold) out.push(`TEXT ${item.x + 1},${item.y},${rest}`);
      }
    }
    out.push('PRINT 1,1');
  }
  return Buffer.concat(out.flatMap((line) => [encodeText(line, profile.encoding), Buffer.from('\r\n')]));
}
