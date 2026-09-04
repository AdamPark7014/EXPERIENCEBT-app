'use client';

import { Badge, Button, Card, CardHeader, EmptyState } from '@boletera/ui';
import { formatClock, formatRelative } from './format';
import type { ScanRecord, ScanVerdict } from './types';
import styles from './scanner.module.scss';

type Props = {
  records: readonly ScanRecord[];
  onClear?: () => void;
  limit?: number;
};

function verdictTone(verdict: ScanVerdict): 'success' | 'danger' | 'neutral' {
  if (verdict === 'approved') return 'success';
  if (verdict === 'rejected') return 'danger';
  return 'neutral';
}

function verdictLabel(verdict: ScanVerdict): string {
  if (verdict === 'approved') return 'OK';
  if (verdict === 'rejected') return 'Denegado';
  return 'En cola';
}

function sourceLabel(source: ScanRecord['source']): string {
  if (source === 'camera') return 'Cámara';
  if (source === 'queue') return 'Cola';
  return 'Teclado';
}

function rowTitle(record: ScanRecord): string {
  return record.ticket?.eventTitle || record.ticket?.code || record.raw.slice(0, 40);
}

function rowDetail(record: ScanRecord): string {
  const parts = [
    record.ticket?.code && record.ticket.code !== rowTitle(record) ? record.ticket.code : null,
    record.reason,
    sourceLabel(record.source),
  ].filter(Boolean);
  return parts.join(' · ') || record.raw.slice(0, 48);
}

/** Historial local reciente de la estación (éxitos, denegados y encolados). */
export function RecentValidations({ records, onClear, limit = 12 }: Props) {
  const items = records.slice(0, limit);

  return (
    <Card className={styles.panel} padding="md">
      <CardHeader
        title="Validaciones recientes"
        description="Historial de esta estación · solo en este navegador"
        actions={
          onClear && items.length > 0 ? (
            <Button type="button" size="sm" variant="ghost" onClick={onClear}>
              Limpiar
            </Button>
          ) : (
            <Badge tone="neutral" variant="outline" size="sm">
              {items.length}
            </Badge>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState
          title="Sin validaciones aún"
          description="Cada escaneo (cámara o teclado) aparece aquí con OK, denegado o en cola."
          illustration="inbox"
          size="sm"
        />
      ) : (
        <ul className={styles.recentList} aria-label="Validaciones recientes">
          {items.map((record) => (
            <li key={record.id} className={styles.recentRow}>
              <Badge tone={verdictTone(record.verdict)} variant="soft" size="sm">
                {verdictLabel(record.verdict)}
              </Badge>
              <div className={styles.recentMeta}>
                <p className={styles.recentTitle}>{rowTitle(record)}</p>
                <p className={styles.recentDetail}>{rowDetail(record)}</p>
              </div>
              <time className={styles.recentTime} dateTime={record.at} title={formatRelative(record.at)}>
                {formatClock(record.at)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
