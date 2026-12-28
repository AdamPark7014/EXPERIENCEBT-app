import type { PrintLine } from '../print-document';
import type { PrinterProfile } from '../printer-profiles';
import { toLatin1 } from './encoding';
import { toLabels } from './label';

/** `^`, `~` y `_` son comandos: viajan en hexadecimal (`^FH`). */
const field = (text: string) =>
  `^FH_^FD${toLatin1(text).replace(/[\^~_]/g, (c) => `_${c.charCodeAt(0).toString(16).toUpperCase()}`)}^FS`;

/** ZPL II (Zebra). Letra D: 12 puntos por carácter, la misma cuadrícula de 48 columnas. */
export function encodeZpl(lines: PrintLine[], profile: PrinterProfile): Buffer {
  const labels = toLabels(lines, profile).map(({ height, items }) => {
    const body = items.flatMap((item) => {
      if (item.type === 'rule') return [`^FO0,${item.y}^GB${profile.dots},2,2^FS`];
      if (item.type === 'qr') return [`^FO${item.x},${item.y}^BQN,2,${item.cell}^FDMA,${item.data}^FS`];
      const font = `^ADN,${18 * item.scale},${10 * item.scale}`;
      const text = `^FO${item.x},${item.y}${font}${field(item.text)}`;
      // La letra D no tiene negrita: se imprime dos veces corrida un punto.
      return item.bold ? [text, `^FO${item.x + 1},${item.y}${font}${field(item.text)}`] : [text];
    });
    return [
      `^XA^CI28^MNN^PW${profile.dots}^LL${height}^LH0,0${profile.cutter ? '^MMC' : '^MMT'}`,
      ...body,
      '^XZ',
    ].join('\n');
  });
  return Buffer.from(`${labels.join('\n')}\n`, 'utf8');
}
