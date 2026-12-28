import type { PrinterEncoding } from '../printer-profiles';

/** Español en CP850; el resto de los signos cae a ASCII. */
const CP850: Record<string, number> = {
  á: 0xa0, é: 0x82, í: 0xa1, ó: 0xa2, ú: 0xa3, Á: 0xb5, É: 0x90, Í: 0xd6, Ó: 0xe0, Ú: 0xe9,
  ñ: 0xa4, Ñ: 0xa5, ü: 0x81, Ü: 0x9a, '¿': 0xa8, '¡': 0xad, '°': 0xf8, '·': 0xfa,
};
const PLAIN: Record<string, string> = {
  '–': '-', '—': '-', '“': '"', '”': '"', '‘': "'", '’': "'", '…': '...', '·': '-', '¿': '', '¡': '',
};

const toAscii = (char: string) =>
  PLAIN[char] ?? (char.normalize('NFD').replace(/[^\x20-\x7e]/g, '') || '?');

/** Deja el texto en caracteres que caben en Latin-1; quita controles para que un nombre no mande comandos. */
export function toLatin1(text: string): string {
  return [...text.normalize('NFC').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')]
    .map((char) => (char.codePointAt(0)! <= 0xff ? char : toAscii(char)))
    .join('');
}

export function encodeText(text: string, encoding: PrinterEncoding): Buffer {
  const clean = toLatin1(text);
  if (encoding === 'cp1252') return Buffer.from(clean, 'latin1');
  return Buffer.concat(
    [...clean].map((char) => {
      if (char.charCodeAt(0) < 0x80) return Buffer.from(char, 'latin1');
      const code = encoding === 'cp850' ? CP850[char] : undefined;
      return code === undefined ? Buffer.from(toAscii(char), 'latin1') : Buffer.from([code]);
    }),
  );
}
