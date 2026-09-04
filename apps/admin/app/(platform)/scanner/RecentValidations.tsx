'use client';

import { Badge, Button, Card, CardHeader, EmptyState } from '@boletera/ui';
import { formatClock, formatRelative } from './format';
import type { ScanDirection, ScanRecord, ScanVerdict } from './types';
import styles from './scanner.module.scss';

type Props = {
  records: readonly ScanRecord[];
  onClear?: () => void;
  limit?: number;
  /** Horizontal snap list for phone / PDA thumbs. */
  swipeable?: boolean;
};

function verdictTone(verdict: ScanVerdict): 'success' | 'danger' | 'neutral' {
  if (verdict === 'approved') return 'success';
  if (verdict === 'rejected') return 'danger';
  return 'neutral';
}

function verdictLabel(verdict: ScanVerdict): string {
  if (verdict === 'approved') return 'OK';
  if (verdict === 'rejected') return 'Denegado';
  if (verdict === 'pending') return '…';
  return 'En cola';
}

function directionLabel(direction: ScanDirection | undefined): string | null {
  if (direction === 'ENTRY') return 'ENTRADA';
  if (direction === 'EXIT') return 'SALIDA';
  return null;
}

function presenceLabel(presence: ScanRecord['presence']): string | null {
  if (presence === 'inside') return 'Dentro';
  if (presence === 'outside') return 'Fuera';
  return null;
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
    presenceLabel(record.presence),
    record.reason,
    sourceLabel(record.source),
  ].filter(Boolean);
  return parts.join(' · ') || record.raw.slice(0, 48);
}

function RecordCard({ record }: { record: ScanRecord }) {
  const dir = directionLabel(record.direction);
  return (
    <>
      <div className={styles.recentBadges}>
        {dir ? (
          <span
            className={`${styles.dirBadge} ${
              record.direction === 'EXIT' ? styles.dirBadgeExit : styles.dirBadgeEntry
            }`}
          >
            {dir}
          </span>
        ) : null}
        <Badge tone={verdictTone(record.verdict)} variant="soft" size="sm">
          {verdictLabel(record.verdict)}
        </Badge>
      </div>
      <div className={styles.recentMeta}>
        <p className={styles.recentTitle}>{rowTitle(record)}</p>
        <p className={styles.recentDetail}>{rowDetail(record)}</p>
      </div>
      <time
        className={styles.recentTime}
        dateTime={record.at}
        title={formatRelative(record.at)}
      >
        {formatClock(record.at)}
      </time>
    </>
  );
}

/** Historial local reciente de la estación (éxitos, denegados y encolados). */
export function RecentValidations({
  records,
  onClear,
  limit = 12,
  swipeable = false,
}: Props) {
  const items = records.filter((r) => r.verdict !== 'pending').slice(0, limit);

  return (
    <Card className={styles.panel} padding="md">
      <CardHeader
        title="Validaciones recientes"
        description={
          swipeable
            ? 'Deslizá horizontal · historial de esta estación'
            : 'Historial de esta estación · solo en este navegador'
        }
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
          description="Cada escaneo (cámara o teclado) aparece aquí con dirección, OK, denegado o en cola."
          illustration="inbox"
          size="sm"
        />
      ) : swipeable ? (
        <ul className={styles.recentSwipe} aria-label="Validaciones recientes (deslizar)">
          {items.map((record) => (
            <li key={record.id} className={styles.recentSwipeCard}>
              <RecordCard record={record} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className={styles.recentList} aria-label="Validaciones recientes">
          {items.map((record) => (
            <li key={record.id} className={styles.recentRow}>
              <RecordCard record={record} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
