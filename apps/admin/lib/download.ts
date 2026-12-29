type Cell = string | number | null | undefined;

/** Descarga un archivo en el navegador. */
export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Celda segura: comillas cuando hace falta y sin fórmulas. Un nombre o una empresa que empieza con = + - @ lo
 * ejecutaría la hoja de cálculo; el apóstrofo hace que lo muestre como texto.
 */
export function csvCell(value: Cell): string {
  let text = value == null ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Descarga renglones como archivo para Excel; el BOM es para que abra bien los acentos. */
export function downloadCsv(filename: string, rows: readonly (readonly Cell[])[]) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n');
  downloadBlob(filename, new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
}
