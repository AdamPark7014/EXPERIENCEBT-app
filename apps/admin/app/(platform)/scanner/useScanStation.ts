'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { http, HttpError } from '@/lib/http';
import { createQueueDrain, type SendOutcome } from './queue-drain';
import {
  createId,
  LOG_LIMIT,
  readLog,
  readQueue,
  readSoundEnabled,
  readStation,
  readDirection,
  readZoneId,
  scanBody,
  writeLog,
  writeQueue,
  writeSoundEnabled,
  writeStation,
  writeDirection,
  writeZoneId,
} from './scan-store';
import type {
  PresenceState,
  QueuedScan,
  ScanApiResponse,
  ScanDenyKind,
  ScanDirection,
  ScanRecord,
  ScanSource,
  ScanStats,
  ScanVerdict,
} from './types';

export type Connectivity = 'online' | 'offline' | 'degraded';

export type ScanFeedback = {
  id: string;
  verdict: ScanVerdict;
  title: string;
  detail: string;
  at: string;
  direction?: ScanDirection;
  presence?: PresenceState;
  denyKind?: ScanDenyKind;
  latencyMs?: number;
};

type UseScanStationResult = {
  station: string;
  setStation: (value: string) => void;
  zoneId: string;
  setZoneId: (value: string) => void;
  direction: ScanDirection;
  setDirection: (value: ScanDirection) => void;
  soundEnabled: boolean;
  setSoundEnabled: (value: boolean) => void;
  online: boolean;
  connectivity: Connectivity;
  queueing: boolean;
  lastResult: ScanFeedback | null;
  clearFeedback: () => void;
  log: ScanRecord[];
  queue: QueuedScan[];
  stats: ScanStats;
  scan: (raw: string, source?: ScanSource) => Promise<void>;
  flushQueue: () => Promise<void>;
  clearLog: () => void;
};

function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1]! + sorted[mid]!) / 2)
    : sorted[mid]!;
}

function computeStats(log: readonly ScanRecord[], queuedCount: number): ScanStats {
  const now = Date.now();
  const minuteAgo = now - 60_000;
  const hourAgo = now - 3_600_000;

  let approved = 0;
  let rejected = 0;
  let queuedInLog = 0;
  let lastMinute = 0;
  let lastHour = 0;
  const latencies: number[] = [];
  const buckets = new Map<number, number>();

  for (const entry of log) {
    const at = Date.parse(entry.at);
    if (!Number.isFinite(at)) continue;
    // queued is never an admission — only approved counts as gate success.
    if (entry.verdict === 'approved') approved += 1;
    else if (entry.verdict === 'rejected') rejected += 1;
    else if (entry.verdict === 'queued') queuedInLog += 1;
    if (entry.verdict === 'approved' || entry.verdict === 'rejected') {
      if (typeof entry.latencyMs === 'number') latencies.push(entry.latencyMs);
      if (at >= minuteAgo) lastMinute += 1;
      if (at >= hourAgo) lastHour += 1;
      const bucket = Math.floor(at / 60_000);
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
    }
  }

  let peak = 0;
  for (const count of buckets.values()) {
    if (count > peak) peak = count;
  }

  const resolved = approved + rejected;
  const rollingWindow = latencies.slice(-20);
  const rollingAvg =
    rollingWindow.length > 0
      ? Math.round(rollingWindow.reduce((sum, ms) => sum + ms, 0) / rollingWindow.length)
      : null;
  return {
    total: log.length,
    approved,
    rejected,
    queued: Math.max(queuedInLog, queuedCount),
    approvalRate: resolved > 0 ? approved / resolved : null,
    throughputPerMin: lastMinute,
    peakPerMin: peak,
    medianLatencyMs: median(latencies),
    rollingAvgLatencyMs: rollingAvg,
    rollingLatencySamples: rollingWindow.length,
    lastHourCount: lastHour,
  };
}

function seatDetail(record: ScanRecord): string {
  const seat = [record.ticket?.section, record.ticket?.row, record.ticket?.seatNumber]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(' · ');
  return [record.ticket?.eventTitle, seat || record.ticket?.code || record.raw]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

/** «Entrada denegada: el boleto…» repite lo que ya dice el título grande. */
export function deniedDetail(reason: string | undefined): string | undefined {
  const text = reason?.replace(/^(entrada|salida) denegada:\s*/i, '');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : undefined;
}

function classifyDeny(reason: string | undefined, direction: ScanDirection): ScanDenyKind {
  const text = (reason ?? '').toLowerCase();
  if (text.includes('zona de esta puerta')) return 'setup';
  if (
    text.includes('ya dentro') ||
    text.includes('ya está dentro') ||
    text.includes('ya usado') ||
    text.includes('already used') ||
    text.includes('already scanned') ||
    text.includes('registra salida') ||
    text.includes('ya dentro — salida')
  ) {
    return 'already_inside';
  }
  if (
    text.includes('no está dentro') ||
    text.includes('no esta dentro') ||
    text.includes('not inside') ||
    text.includes('no hay salida') ||
    text.includes('ya fuera')
  ) {
    return 'not_inside';
  }
  if (direction === 'ENTRY' && (text.includes('usado') || text.includes('used'))) {
    return 'already_inside';
  }
  if (direction === 'EXIT' && (text.includes('dentro') || text.includes('inside'))) {
    return 'not_inside';
  }
  return 'generic';
}

function resolvePresence(
  verdict: ScanVerdict,
  direction: ScanDirection,
  denyKind?: ScanDenyKind,
): PresenceState {
  if (verdict === 'approved') return direction === 'EXIT' ? 'outside' : 'inside';
  if (denyKind === 'already_inside') return 'inside';
  if (denyKind === 'not_inside') return 'outside';
  return 'unknown';
}

function feedbackFrom(record: ScanRecord): ScanFeedback {
  const direction = record.direction;
  const presence = record.presence;
  const denyKind = record.denyKind;

  if (record.verdict === 'approved') {
    const entry = direction !== 'EXIT';
    return {
      id: record.id,
      verdict: 'approved',
      title: entry ? 'Pasa' : 'Salida registrada',
      detail: seatDetail(record),
      at: record.at,
      direction: direction ?? (entry ? 'ENTRY' : 'EXIT'),
      presence: presence ?? (entry ? 'inside' : 'outside'),
    };
  }
  if (record.verdict === 'queued') {
    return {
      id: record.id,
      verdict: 'queued',
      title: 'Sin confirmar',
      detail: record.reason ?? 'No hay red. No dejes pasar hasta ver «Pasa».',
      at: record.at,
      direction,
      presence: 'unknown',
    };
  }

  const kind = denyKind ?? classifyDeny(record.reason, direction ?? 'ENTRY');
  if (kind === 'setup') {
    return {
      id: record.id,
      verdict: 'rejected',
      title: 'Falta elegir la zona',
      detail: 'El boleto no se ha revisado. Elige la zona de esta puerta y vuelve a leerlo.',
      at: record.at,
      direction,
      presence: 'unknown',
      denyKind: 'setup',
    };
  }
  if (kind === 'already_inside') {
    return {
      id: record.id,
      verdict: 'rejected',
      title: 'Ya entró',
      detail: deniedDetail(record.reason) ?? seatDetail(record),
      at: record.at,
      direction: direction ?? 'ENTRY',
      presence: 'inside',
      denyKind: 'already_inside',
    };
  }
  if (kind === 'not_inside') {
    return {
      id: record.id,
      verdict: 'rejected',
      title: 'Ya está fuera',
      detail: deniedDetail(record.reason) ?? seatDetail(record),
      at: record.at,
      direction: direction ?? 'EXIT',
      presence: 'outside',
      denyKind: 'not_inside',
    };
  }
  return {
    id: record.id,
    verdict: 'rejected',
    title: 'No pasa',
    detail: deniedDetail(record.reason) ?? 'Código no válido',
    at: record.at,
    direction,
    presence: presence ?? 'unknown',
    denyKind: 'generic',
  };
}

/** PDA haptic: short pulse OK, longer/double on deny. No-op if unsupported. */
function haptic(record: ScanRecord): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    if (record.verdict === 'approved') {
      navigator.vibrate(40);
    } else if (record.verdict === 'rejected' && record.denyKind === 'already_inside') {
      navigator.vibrate([80, 40, 80]);
    } else if (record.verdict === 'rejected') {
      navigator.vibrate(120);
    } else {
      navigator.vibrate(30);
    }
  } catch {
    /* vibrate opcional */
  }
}

function reportClientLatency(scanId: string | undefined, latencyMs: number): void {
  if (!scanId || !Number.isFinite(latencyMs) || latencyMs < 0) return;
  void http(`/access/scans/${encodeURIComponent(scanId)}/latency`, {
    method: 'PATCH',
    body: { clientLatencyMs: Math.round(latencyMs) },
  }).catch(() => undefined);
}

function playTone(record: ScanRecord, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    const verdict = record.verdict;
    const direction = record.direction ?? 'ENTRY';
    const denyKind = record.denyKind;

    if (verdict === 'approved' && direction === 'EXIT') {
      // SALIDA: chime descendente (plata / distinto a entrada).
      osc.type = 'sine';
      osc.frequency.setValueAtTime(988, now);
      osc.frequency.setValueAtTime(740, now + 0.09);
      osc.frequency.setValueAtTime(587, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.34);
    } else if (verdict === 'approved') {
      // ENTRADA: chime ascendente.
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.setValueAtTime(988, now + 0.08);
      osc.frequency.setValueAtTime(1175, now + 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (verdict === 'rejected' && denyKind === 'already_inside') {
      // Deny fuerte: doble buzz grave.
      osc.type = 'square';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.setValueAtTime(140, now + 0.16);
      osc.frequency.setValueAtTime(180, now + 0.32);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.2, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (verdict === 'rejected') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.2);
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 600);
  } catch {
    /* audio opcional */
  }
}

function errorMessage(cause: unknown): string {
  if (cause instanceof HttpError) return cause.message;
  if (cause instanceof Error && cause.message) return cause.message;
  return 'Escaneo rechazado';
}

function enrichRecord(
  base: Omit<ScanRecord, 'presence' | 'denyKind'> &
    Partial<Pick<ScanRecord, 'presence' | 'denyKind'>>,
): ScanRecord {
  const direction = base.direction ?? 'ENTRY';
  const denyKind =
    base.verdict === 'rejected'
      ? (base.denyKind ?? classifyDeny(base.reason, direction))
      : undefined;
  const presence =
    base.presence ?? resolvePresence(base.verdict, direction, denyKind);
  return {
    ...base,
    direction,
    ...(denyKind ? { denyKind } : {}),
    presence,
  };
}

export function useScanStation(): UseScanStationResult {
  const [station, setStationState] = useState('');
  const [zoneId, setZoneIdState] = useState('');
  const [direction, setDirectionState] = useState<ScanDirection>('ENTRY');
  const [soundEnabled, setSoundState] = useState(true);
  const [online, setOnline] = useState(true);
  const [degraded, setDegraded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<ScanRecord[]>([]);
  const [queue, setQueue] = useState<QueuedScan[]>([]);
  const [lastResult, setLastResult] = useState<ScanFeedback | null>(null);

  const stationRef = useRef(station);
  const zoneIdRef = useRef(zoneId);
  const directionRef = useRef<ScanDirection>(direction);
  const soundRef = useRef(soundEnabled);
  const busyRef = useRef(false);
  directionRef.current = direction;
  stationRef.current = station;
  zoneIdRef.current = zoneId;
  soundRef.current = soundEnabled;

  useEffect(() => {
    const existing = readStation();
    const initial = existing || `Puerta-${String(Date.now()).slice(-4)}`;
    setStationState(initial);
    if (!existing) writeStation(initial);
    setZoneIdState(readZoneId());
    setSoundState(readSoundEnabled());
    setDirectionState(readDirection());
    setLog(readLog());
    setQueue(readQueue());
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
  }, []);

  const persistLog = useCallback((next: ScanRecord[]) => {
    const trimmed = next.slice(0, LOG_LIMIT);
    setLog(trimmed);
    writeLog(trimmed);
  }, []);

  const persistQueue = useCallback((next: QueuedScan[]) => {
    setQueue(next);
    writeQueue(next);
  }, []);

  const pushRecord = useCallback(
    (record: ScanRecord) => {
      const enriched = enrichRecord(record);
      persistLog([enriched, ...readLog()].slice(0, LOG_LIMIT));
      setLastResult(feedbackFrom(enriched));
      playTone(enriched, soundRef.current);
      haptic(enriched);
    },
    [persistLog],
  );

  /** Replace a queued log row with the server outcome (same id). Never treat queued as admitted. */
  const resolveQueuedRecord = useCallback(
    (record: ScanRecord) => {
      const enriched = enrichRecord(record);
      const current = readLog();
      const idx = current.findIndex((row) => row.id === enriched.id);
      const next =
        idx >= 0
          ? current.map((row, i) => (i === idx ? enriched : row))
          : [enriched, ...current];
      persistLog(next.slice(0, LOG_LIMIT));
      setLastResult(feedbackFrom(enriched));
      playTone(enriched, soundRef.current);
      haptic(enriched);
    },
    [persistLog],
  );

  const sendQueued = useCallback(
    async (item: QueuedScan): Promise<SendOutcome> => {
      const started = performance.now();
      try {
        const res = await http<ScanApiResponse>('/access/scan', {
          method: 'POST',
          headers: { 'Idempotency-Key': item.id.slice(0, 128) },
          body: {
            ...scanBody(
              item.raw,
              item.direction ?? directionRef.current,
              item.zoneId || zoneIdRef.current,
            ),
            scannedBy: item.station || stationRef.current || 'admin-scanner',
            channel: 'ADMIN',
            // El QR rota cada 15 s: la API lo comprueba contra la hora en que se leyó, no la del envío.
            offlineScannedAt: item.at,
          },
        });
        const latencyMs = Math.round(performance.now() - started);
        reportClientLatency(res.scanId, latencyMs);
        // Only mark approved after a successful server response — never while still queued.
        resolveQueuedRecord({
          id: item.id,
          raw: item.raw,
          verdict: res.success ? 'approved' : 'rejected',
          at: new Date().toISOString(),
          source: 'queue',
          station: item.station || stationRef.current,
          direction: res.direction ?? item.direction ?? directionRef.current,
          zoneId: item.zoneId || zoneIdRef.current || undefined,
          ticket: res.ticket,
          latencyMs,
          reason: res.success ? undefined : 'Sin éxito',
        });
      } catch (cause) {
        // Sesión vencida o demasiados envíos seguidos no dicen nada del boleto: se queda en la cola.
        if (cause instanceof HttpError && (cause.status === 401 || cause.status === 429)) {
          return 'pause';
        }
        if (cause instanceof HttpError && cause.status !== null && cause.status < 500) {
          resolveQueuedRecord({
            id: item.id,
            raw: item.raw,
            verdict: 'rejected',
            at: new Date().toISOString(),
            source: 'queue',
            station: item.station || stationRef.current,
            direction: item.direction ?? directionRef.current,
            zoneId: item.zoneId || zoneIdRef.current || undefined,
            reason: errorMessage(cause),
            latencyMs: Math.round(performance.now() - started),
          });
        } else {
          return 'retry';
        }
      }
      return 'done';
    },
    [resolveQueuedRecord],
  );

  // Uno por estación: así dos avisos de «volvió la red» no envían la cola dos veces.
  const drainQueue = useMemo(
    () => createQueueDrain<QueuedScan>({ read: readQueue, write: persistQueue, send: sendQueued }),
    [persistQueue, sendQueued],
  );

  const flushQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!readQueue().length) return;
    setDegraded((await drainQueue()) > 0);
  }, [drainQueue]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flushQueue();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    if (navigator.onLine) void flushQueue();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  const scan = useCallback(
    async (raw: string, source: ScanSource = 'manual') => {
      const value = raw.trim();
      if (!value || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);

      const stationName = stationRef.current.trim() || 'admin-scanner';
      const activeZoneId = zoneIdRef.current.trim() || undefined;
      const started = performance.now();
      const readAt = new Date().toISOString();
      // Stable across offline enqueue → flush retries (server Idempotency-Key).
      const attemptId = createId();

      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const item: QueuedScan = {
            id: attemptId,
            raw: value,
            at: readAt,
            station: stationName,
            source,
            direction: directionRef.current,
            ...(activeZoneId ? { zoneId: activeZoneId } : {}),
          };
          persistQueue([...readQueue(), item]);
          pushRecord({
            id: item.id,
            raw: value,
            verdict: 'queued',
            at: item.at,
            source,
            station: stationName,
            direction: directionRef.current,
            zoneId: activeZoneId,
            reason: 'No hay red. No dejes pasar hasta ver «Pasa».',
            ticket: { code: value.slice(0, 48), eventTitle: 'Cola local' },
          });
          return;
        }

        try {
          const res = await http<ScanApiResponse>('/access/scan', {
            method: 'POST',
            headers: { 'Idempotency-Key': attemptId.slice(0, 128) },
            body: {
              ...scanBody(value, directionRef.current, activeZoneId),
              scannedBy: stationName,
              channel: 'ADMIN',
            },
          });
          setDegraded(false);
          const latencyMs = Math.round(performance.now() - started);
          reportClientLatency(res.scanId, latencyMs);
          pushRecord({
            id: attemptId,
            raw: value,
            verdict: res.success ? 'approved' : 'rejected',
            at: new Date().toISOString(),
            source,
            station: stationName,
            direction: res.direction ?? directionRef.current,
            zoneId: activeZoneId,
            ticket: res.ticket,
            latencyMs,
            reason: res.success ? undefined : 'Sin éxito',
          });
        } catch (cause) {
          const networkish =
            cause instanceof HttpError && (cause.status === null || cause.status >= 500);
          if (networkish) {
            setDegraded(true);
            const item: QueuedScan = {
              id: attemptId,
              raw: value,
              at: readAt,
              station: stationName,
              source,
              direction: directionRef.current,
              ...(activeZoneId ? { zoneId: activeZoneId } : {}),
            };
            persistQueue([...readQueue(), item]);
            pushRecord({
              id: item.id,
              raw: value,
              verdict: 'queued',
              at: item.at,
              source,
              station: stationName,
              direction: directionRef.current,
              zoneId: activeZoneId,
              reason: 'La conexión falla. No dejes pasar hasta ver «Pasa».',
              ticket: { code: value.slice(0, 48), eventTitle: 'Cola' },
            });
          } else {
            pushRecord({
              id: attemptId,
              raw: value,
              verdict: 'rejected',
              at: new Date().toISOString(),
              source,
              station: stationName,
              direction: directionRef.current,
              zoneId: activeZoneId,
              reason: errorMessage(cause),
              latencyMs: Math.round(performance.now() - started),
            });
          }
        }
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [persistQueue, pushRecord],
  );

  const setStation = useCallback((value: string) => {
    setStationState(value);
    writeStation(value);
  }, []);

  const setZoneId = useCallback((value: string) => {
    setZoneIdState(value);
    zoneIdRef.current = value;
    writeZoneId(value);
  }, []);

  const setDirection = useCallback((value: ScanDirection) => {
    setDirectionState(value);
    directionRef.current = value;
    writeDirection(value);
  }, []);

  const setSoundEnabled = useCallback((value: boolean) => {
    setSoundState(value);
    writeSoundEnabled(value);
  }, []);

  const clearLog = useCallback(() => {
    persistLog([]);
    setLastResult(null);
  }, [persistLog]);

  const clearFeedback = useCallback(() => setLastResult(null), []);

  const stats = useMemo(() => computeStats(log, queue.length), [log, queue.length]);

  const connectivity: Connectivity = !online ? 'offline' : degraded ? 'degraded' : 'online';

  return {
    station,
    setStation,
    zoneId,
    setZoneId,
    direction,
    setDirection,
    soundEnabled,
    setSoundEnabled,
    online,
    connectivity,
    queueing: busy,
    lastResult,
    clearFeedback,
    log,
    queue,
    stats,
    scan,
    flushQueue,
    clearLog,
  };
}
