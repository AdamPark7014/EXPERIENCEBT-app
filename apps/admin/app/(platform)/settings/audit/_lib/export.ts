import { downloadCsv } from '@/lib/download';
import type { AuditEntry } from '@/lib/queries/audit';
import { entryDetail } from './detail';
import { entryLabel } from './labels';

/** Descarga lo que se ve, con las mismas palabras. */
export function downloadAuditCsv(entries: readonly AuditEntry[], who: (entry: AuditEntry) => string) {
  const rows = entries.map((entry) => [
    new Date(entry.createdAt).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }),
    entryLabel(entry),
    entryDetail(entry),
    who(entry),
    entry.ipAddress ?? '',
  ]);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  downloadCsv(`auditoria-${today}.csv`, [['Fecha', 'Qué pasó', 'Detalle', 'Quién', 'Dirección IP'], ...rows]);
}
