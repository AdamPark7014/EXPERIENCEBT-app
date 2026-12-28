import { layout, type PrintBlock, type PrintLine } from '../print-document';
import type { PrinterLanguage, PrinterProfile } from '../printer-profiles';
import { encodeEscPos } from './escpos.driver';
import { encodeStar } from './star.driver';
import { encodeTspl } from './tspl.driver';
import { encodeZpl } from './zpl.driver';

/** Un lenguaje nuevo es un archivo en esta carpeta y una línea aquí. */
const DRIVERS: Record<PrinterLanguage, (lines: PrintLine[], profile: PrinterProfile) => Buffer> = {
  escpos: encodeEscPos,
  star: encodeStar,
  zpl: encodeZpl,
  tspl: encodeTspl,
};

export function encodeForPrinter(blocks: PrintBlock[], profile: PrinterProfile): Buffer {
  return DRIVERS[profile.language](layout(blocks, profile.columns), profile);
}
