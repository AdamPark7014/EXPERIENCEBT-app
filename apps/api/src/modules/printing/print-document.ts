/**
 * Documento de impresión neutro: qué dice el papel, sin saber qué impresora lo va a sacar.
 * Cada lenguaje (ESC/POS, Star, ZPL, TSPL) lo traduce en `drivers/`.
 */
export type PrintBlock =
  | { type: 'text'; text: string; align?: 'left' | 'center'; bold?: boolean; scale?: 1 | 2 }
  | { type: 'row'; left: string; right: string; bold?: boolean }
  | { type: 'rule' }
  | { type: 'space' }
  | { type: 'qr'; data: string }
  /** Fin de un boleto: corta, o deja espacio para arrancarlo si no hay cuchilla. */
  | { type: 'cut' };

/** Renglón ya medido: cabe en el ancho del papel. */
export type PrintLine =
  | { type: 'line'; text: string; align: 'left' | 'center'; bold: boolean; scale: 1 | 2 }
  | Extract<PrintBlock, { type: 'rule' | 'space' | 'qr' | 'cut' }>;

/** Parte el texto en renglones sin cortar palabras, salvo las que no caben enteras. */
export function wrap(text: string, columns: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (let word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    if (current && current.length + 1 + word.length <= columns) {
      current += ` ${word}`;
      continue;
    }
    if (current) lines.push(current);
    while (word.length > columns) {
      lines.push(word.slice(0, columns));
      word = word.slice(columns);
    }
    current = word;
  }
  if (current) lines.push(current);
  return lines;
}

/** Mide el documento contra las columnas de la impresora. */
export function layout(blocks: PrintBlock[], columns: number): PrintLine[] {
  return blocks.flatMap((block): PrintLine[] => {
    if (block.type === 'text') {
      const scale = block.scale ?? 1;
      return wrap(block.text, Math.floor(columns / scale)).map((text) => ({
        type: 'line',
        text,
        align: block.align ?? 'left',
        bold: block.bold ?? false,
        scale,
      }));
    }
    if (block.type === 'row') {
      const base = { type: 'line', align: 'left', bold: block.bold ?? false, scale: 1 } as const;
      const gap = columns - block.left.length - block.right.length;
      if (gap >= 1) return [{ ...base, text: block.left + ' '.repeat(gap) + block.right }];
      // No caben juntos: el valor baja completo, nunca se recorta.
      return [...wrap(block.left, columns), ...wrap(block.right, columns)].map((text) => ({ ...base, text }));
    }
    return [block];
  });
}
