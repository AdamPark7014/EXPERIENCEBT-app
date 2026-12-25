import type { AuditEntry } from '@/lib/queries/audit';
import { entryDetail } from './detail';
import { entryLabel } from './labels';

function cell(value: string): string {
  // Un texto que empieza así lo ejecutaría Excel como fórmula.
  const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Descarga lo que se ve, con las mismas palabras. */
export function downloadAuditCsv(entries: readonly AuditEntry[], who: (entry: AuditEntry) => string) {
  const rows = entries.map((entry) => [
    new Date(entry.createdAt).toLocaleString('es-MX'),
    entryLabel(entry),
    entryDetail(entry),
    who(entry),
    entry.ipAddress ?? '',
  ]);
  const csv = [['Fecha', 'Qué pasó', 'Detalle', 'Quién', 'Dirección IP'], ...rows]
    .map((row) => row.map(cell).join(','))
    .join('\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
