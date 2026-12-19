/**
 * Celda CSV segura: comillas cuando hace falta y sin fórmulas.
 *
 * Un título de evento o un correo que empieza con = + - @ se ejecuta como
 * fórmula al abrir el archivo en Excel o Sheets (inyección CSV). Se antepone
 * un apóstrofo para que la hoja lo muestre como texto.
 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(',');
}
