import type { MetricsRangeKey, SettlementPeriod } from './types';

export const RANGE_OPTIONS: ReadonlyArray<{
  value: MetricsRangeKey;
  label: string;
  days: number;
}> = [
  { value: 'all', label: 'Todo', days: 365 },
  { value: '7d', label: '7 días', days: 7 },
  { value: '30d', label: '30 días', days: 30 },
  { value: '90d', label: '90 días', days: 90 },
];

export const SETTLEMENT_OPTIONS: ReadonlyArray<{
  value: SettlementPeriod;
  label: string;
}> = [
  { value: 'DAILY', label: 'Diaria' },
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'MONTHLY', label: 'Mensual' },
];

export function isMetricsRangeKey(value: string): value is MetricsRangeKey {
  return value === 'all' || value === '7d' || value === '30d' || value === '90d';
}

export function isSettlementPeriod(value: string): value is SettlementPeriod {
  return value === 'DAILY' || value === 'WEEKLY' || value === 'MONTHLY';
}

export function metricsRangeIso(range: MetricsRangeKey): { from: string; to: string } {
  const days = RANGE_OPTIONS.find((o) => o.value === range)?.days ?? 30;
  // Redondeado al minuto: con la hora exacta cada render cambia la llave y la consulta se repite.
  const to = new Date(Math.floor(Date.now() / 60_000) * 60_000);
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function money(amount: string | number | null | undefined, currency = 'MXN'): string {
  const n = typeof amount === 'number' ? amount : Number(amount ?? 0);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('es-MX', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  });
}

export function formatCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('es-MX', { maximumFractionDigits: 0 });
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('es-MX', { maximumFractionDigits: digits })} %`;
}

export function formatKpiValue(
  value: number,
  unit: 'mxn' | 'count' | 'percent' | 'ratio' | undefined,
): string {
  if (unit === 'mxn') return money(value);
  if (unit === 'percent') return formatPercent(value);
  if (unit === 'ratio') {
    return value.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  }
  return formatCount(value);
}

export function kpiDeltaRatio(deltaPercent: number | null | undefined): number | undefined {
  // Un «0.0% vs. periodo anterior» no dice nada: sin cambio, no se muestra.
  if (!deltaPercent || !Number.isFinite(deltaPercent)) return undefined;
  return deltaPercent / 100;
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export { channelLabel } from '@/lib/event-art';

export function paceRiskLabel(
  risk: 'on_track' | 'watch' | 'at_risk' | 'critical',
): string {
  switch (risk) {
    case 'on_track':
      return 'En ritmo';
    case 'watch':
      return 'Observar';
    case 'at_risk':
      return 'En riesgo';
    case 'critical':
      return 'Crítico';
  }
}

export function paceRiskTone(
  risk: 'on_track' | 'watch' | 'at_risk' | 'critical',
): 'success' | 'info' | 'warning' | 'danger' {
  switch (risk) {
    case 'on_track':
      return 'success';
    case 'watch':
      return 'info';
    case 'at_risk':
      return 'warning';
    case 'critical':
      return 'danger';
  }
}

/** Efectivo que debía haber en la caja (fondo + ventas en efectivo − retiros), no lo vendido. */
export function zReportTotal(report: unknown): number {
  if (!report || typeof report !== 'object') return 0;
  const record = report as Record<string, unknown>;
  const raw = record.expectedCash;
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/** Filename slug from surface brand — terror → casa-del-terror, else demo. */
export function tenantExportSlug(brandId: string | null | undefined): string {
  const raw = (brandId ?? 'experiencebt').trim().toLowerCase();
  if (raw === 'terror' || raw.startsWith('terror-') || raw === 'casa-del-terror') {
    return 'casa-del-terror';
  }
  if (
    raw === 'demo' ||
    raw === 'experiencebt' ||
    raw === 'platform' ||
    raw === 'corporate' ||
    raw === 'pumpkin' ||
    raw.startsWith('pumpkin')
  ) {
    return 'demo';
  }
  const safe = raw.replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
  return safe || 'demo';
}

/** `terror-acceso-30d.csv` — tenant-aware export names for demo + terror. */
export function tenantExportFilename(
  brandId: string | null | undefined,
  kind: string,
  rangeKey?: string,
): string {
  const tenant = tenantExportSlug(brandId);
  const kindSafe = kind.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const range = rangeKey ? `-${rangeKey}` : '';
  return `${tenant}-${kindSafe}${range}.csv`;
}

/** Lo que contó el cajero al cerrar, la diferencia con lo esperado y lo que dejó dicho. */
export function zReportCount(report: unknown): { counted: number | null; variance: number | null; note: string } {
  const r = (report && typeof report === 'object' ? report : {}) as Record<string, unknown>;
  const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return {
    counted: num(r.closingCashCounted),
    variance: num(r.variance),
    note: typeof r.closingNote === 'string' ? r.closingNote : '',
  };
}
