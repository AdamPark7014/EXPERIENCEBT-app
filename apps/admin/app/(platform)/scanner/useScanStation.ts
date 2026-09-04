'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { http, HttpError } from '@/lib/http';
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
  /** RTT cliente → API (ms); ausente si no hubo round-trip (cola offline). */
  latencyMs?: number;
};

type UseScanStationResult = {
  station: string;
  setStation: (value: string) => void;
<<<<<<< HEAD
  zoneId: string;
  setZoneId: (value: string) => void;
  direction: 'ENTRY' | 'EXIT';
  setDirection: (value: 'ENTRY' | 'EXIT') => void;
=======
  direction: ScanDirection;
  setDirection: (value: ScanDirection) => void;
  /** One tap: ENTRY ↔ EXIT. */
  flipDirection: () => void;
>>>>>>> cursor/scanner-terror-ux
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
  let queued = 0;
  let lastMinute = 0;
  let lastHour = 0;
  const latencies: number[] = [];
  const buckets = new Map<number, number>();

  for (const entry of log) {
    const at = Date.parse(entry.at);
    if (!Number.isFinite(at)) continue;
    if (entry.verdict === 'approved') approved += 1;
    else if (entry.verdict === 'rejected') rejected += 1;
    else if (entry.verdict === 'queued') queued += 1;
    if (typeof entry.latencyMs === 'number') latencies.push(entry.latencyMs);
    if (at >= minuteAgo) lastMinute += 1;
    if (at >= hourAgo) lastHour += 1;
    const bucket = Math.floor(at / 60_000);
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }

  let peak = 0;
  for (const count of buckets.values()) {
    if (count > peak) peak = count;
  }

  const resolved = approved + rejected;
  return {
    total: log.length,
    approved,
    rejected,
    queued: Math.max(queued, queuedCount),
    approvalRate: resolved > 0 ? approved / resolved : null,
    throughputPerMin: lastMinute,
    peakPerMin: peak,
    medianLatencyMs: median(latencies),
    lastHourCount: lastHour,
  };
}

function seatDetail(record: ScanRecord): string {
  const seat = [record.ticket?.section, record.ticket?.row, record.ticket?.seatNumber]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(' · ');
  return [record.ticket?.eventTitle, seat || record.ticket?.code || record.raw]
    .filter((part): part is string => Boolean(part))
    .join(' — ');
}

function classifyDeny(reason: string | undefined, direction: ScanDirection): ScanDenyKind {
  const text = (reason ?? '').toLowerCase();
  if (
    text.includes('ya dentro') ||
    text.includes('ya usado') ||
    text.includes('already used') ||
    text.includes('already scanned') ||
    text.includes('registra salida')
  ) {
    return 'already_inside';
  }
  if (
    text.includes('no está dentro') ||
    text.includes('no esta dentro') ||
    text.includes('not inside') ||
    text.includes('no hay salida')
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

function withLatency(
  feedback: ScanFeedback,
  latencyMs: number | undefined,
): ScanFeedback {
  return typeof latencyMs === 'number' ? { ...feedback, latencyMs } : feedback;
}

function feedbackFrom(record: ScanRecord): ScanFeedback {
  const direction = record.direction;
  const presence = record.presence;
  const denyKind = record.denyKind;
  const latencyMs = record.latencyMs;

  if (record.verdict === 'pending') {
    return {
      id: record.id,
      verdict: 'pending',
      title: direction === 'EXIT' ? 'Validando salida…' : 'Validando entrada…',
      detail: record.ticket?.code ?? record.raw.slice(0, 48),
      at: record.at,
      direction: direction ?? 'ENTRY',
      presence: 'unknown',
    };
  }

  if (record.verdict === 'approved') {
    const entry = direction !== 'EXIT';
    return withLatency(
      {
        id: record.id,
        verdict: 'approved',
        title: entry ? 'ENTRADA registrada' : 'SALIDA registrada',
        detail: seatDetail(record),
        at: record.at,
        direction: direction ?? (entry ? 'ENTRY' : 'EXIT'),
        presence: presence ?? (entry ? 'inside' : 'outside'),
      },
      latencyMs,
    );
  }
  if (record.verdict === 'queued') {
    return withLatency(
      {
        id: record.id,
        verdict: 'queued',
        title: 'Guardado en cola — sin confirmar',
        detail:
          record.reason ??
          'No hay respuesta del servidor. No marques acceso hasta sincronizar.',
        at: record.at,
        direction,
        presence: 'unknown',
      },
      latencyMs,
    );
  }

  const kind = denyKind ?? classifyDeny(record.reason, direction ?? 'ENTRY');
  if (kind === 'already_inside') {
    return withLatency(
      {
        id: record.id,
        verdict: 'rejected',
        title: 'Ya dentro — registra SALIDA primero',
        detail: record.reason ?? 'Doble entrada bloqueada. Cambia a SALIDA o pide que salga.',
        at: record.at,
        direction: direction ?? 'ENTRY',
        presence: 'inside',
        denyKind: 'already_inside',
      },
      latencyMs,
    );
  }
  if (kind === 'not_inside') {
    return withLatency(
      {
        id: record.id,
        verdict: 'rejected',
        title: 'No está dentro',
        detail: record.reason ?? 'No hay salida que registrar para este boleto.',
        at: record.at,
        direction: direction ?? 'EXIT',
        presence: 'outside',
        denyKind: 'not_inside',
      },
      latencyMs,
    );
  }
  return withLatency(
    {
      id: record.id,
      verdict: 'rejected',
      title: 'Acceso denegado',
      detail: record.reason ?? 'Código no válido',
      at: record.at,
      direction,
      presence: presence ?? 'unknown',
      denyKind: 'generic',
    },
    latencyMs,
  );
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
<<<<<<< HEAD
  const [zoneId, setZoneIdState] = useState('');
  const [direction, setDirectionState] = useState<'ENTRY' | 'EXIT'>('ENTRY');
=======
  const [direction, setDirectionState] = useState<ScanDirection>('ENTRY');
>>>>>>> cursor/scanner-terror-ux
  const [soundEnabled, setSoundState] = useState(true);
  const [online, setOnline] = useState(true);
  const [degraded, setDegraded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<ScanRecord[]>([]);
  const [queue, setQueue] = useState<QueuedScan[]>([]);
  const [lastResult, setLastResult] = useState<ScanFeedback | null>(null);

  const stationRef = useRef(station);
<<<<<<< HEAD
  const zoneIdRef = useRef(zoneId);
  const directionRef = useRef<'ENTRY' | 'EXIT'>(direction);
=======
  const directionRef = useRef<ScanDirection>(direction);
>>>>>>> cursor/scanner-terror-ux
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
    },
    [persistLog],
  );

  const flushQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const items = readQueue();
    if (!items.length) return;

    const remaining: QueuedScan[] = [];
    let hadFailure = false;

    for (const item of items) {
      const started = performance.now();
      try {
        const res = await http<ScanApiResponse>('/access/scan', {
          method: 'POST',
          body: {
            ...scanBody(
              item.raw,
              item.direction ?? directionRef.current,
              item.zoneId || zoneIdRef.current,
            ),
            scannedBy: item.station || stationRef.current || 'admin-scanner',
            channel: 'ADMIN',
          },
        });
        pushRecord({
          id: createId(),
          raw: item.raw,
          verdict: res.success ? 'approved' : 'rejected',
          at: new Date().toISOString(),
          source: 'queue',
          station: item.station || stationRef.current,
<<<<<<< HEAD
          zoneId: item.zoneId || zoneIdRef.current || undefined,
=======
          direction: res.direction ?? item.direction ?? directionRef.current,
>>>>>>> cursor/scanner-terror-ux
          ticket: res.ticket,
          latencyMs: Math.round(performance.now() - started),
        });
      } catch (cause) {
        hadFailure = true;
        if (cause instanceof HttpError && cause.status !== null && cause.status < 500) {
          pushRecord({
            id: createId(),
            raw: item.raw,
            verdict: 'rejected',
            at: new Date().toISOString(),
            source: 'queue',
            station: item.station || stationRef.current,
<<<<<<< HEAD
            zoneId: item.zoneId || zoneIdRef.current || undefined,
=======
            direction: item.direction ?? directionRef.current,
>>>>>>> cursor/scanner-terror-ux
            reason: errorMessage(cause),
            latencyMs: Math.round(performance.now() - started),
          });
        } else {
          remaining.push(item);
        }
      }
    }

    persistQueue(remaining);
    setDegraded(hadFailure && remaining.length > 0);
    if (!remaining.length) setDegraded(false);
  }, [persistQueue, pushRecord]);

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
      const directionNow = directionRef.current;

      // Optimistic UI: paint feedback in the same turn as keypress submit (<100ms).
      setLastResult({
        id: createId(),
        verdict: 'pending',
        title: directionNow === 'EXIT' ? 'Validando salida…' : 'Validando entrada…',
        detail: value.slice(0, 48),
        at: new Date().toISOString(),
        direction: directionNow,
        presence: 'unknown',
      });

      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const item: QueuedScan = {
            id: createId(),
            raw: value,
            at: new Date().toISOString(),
            station: stationName,
            source,
<<<<<<< HEAD
            direction: directionRef.current,
            ...(activeZoneId ? { zoneId: activeZoneId } : {}),
=======
            direction: directionNow,
>>>>>>> cursor/scanner-terror-ux
          };
          persistQueue([...readQueue(), item]);
          pushRecord({
            id: item.id,
            raw: value,
            verdict: 'queued',
            at: item.at,
            source,
            station: stationName,
<<<<<<< HEAD
            zoneId: activeZoneId,
            ticket: { code: value.slice(0, 48), eventTitle: 'En cola offline' },
=======
            direction: directionNow,
            reason: 'Sin red — pendiente de sincronizar',
            ticket: { code: value.slice(0, 48), eventTitle: 'Cola local (sin confirmar)' },
>>>>>>> cursor/scanner-terror-ux
          });
          return;
        }

        try {
          const res = await http<ScanApiResponse>('/access/scan', {
            method: 'POST',
            body: {
<<<<<<< HEAD
              ...scanBody(value, directionRef.current, activeZoneId),
=======
              ...scanBody(value, directionNow),
>>>>>>> cursor/scanner-terror-ux
              scannedBy: stationName,
              channel: 'ADMIN',
            },
          });
          setDegraded(false);
          pushRecord({
            id: createId(),
            raw: value,
            verdict: res.success ? 'approved' : 'rejected',
            at: new Date().toISOString(),
            source,
            station: stationName,
<<<<<<< HEAD
            zoneId: activeZoneId,
=======
            direction: res.direction ?? directionNow,
>>>>>>> cursor/scanner-terror-ux
            ticket: res.ticket,
            latencyMs: Math.round(performance.now() - started),
            reason: res.success ? undefined : 'Respuesta sin éxito',
          });
        } catch (cause) {
          const networkish =
            cause instanceof HttpError && (cause.status === null || cause.status >= 500);
          if (networkish) {
            setDegraded(true);
            const item: QueuedScan = {
              id: createId(),
              raw: value,
              at: new Date().toISOString(),
              station: stationName,
              source,
<<<<<<< HEAD
              direction: directionRef.current,
              ...(activeZoneId ? { zoneId: activeZoneId } : {}),
=======
              direction: directionNow,
>>>>>>> cursor/scanner-terror-ux
            };
            persistQueue([...readQueue(), item]);
            pushRecord({
              id: item.id,
              raw: value,
              verdict: 'queued',
              at: item.at,
              source,
              station: stationName,
<<<<<<< HEAD
              zoneId: activeZoneId,
              reason: 'Servicio degradado — encolado',
              ticket: { code: value.slice(0, 48), eventTitle: 'En cola (degradado)' },
=======
              direction: directionNow,
              reason: 'Servicio degradado — encolado sin confirmar',
              ticket: { code: value.slice(0, 48), eventTitle: 'Cola (API inestable)' },
>>>>>>> cursor/scanner-terror-ux
            });
          } else {
            pushRecord({
              id: createId(),
              raw: value,
              verdict: 'rejected',
              at: new Date().toISOString(),
              source,
              station: stationName,
<<<<<<< HEAD
              zoneId: activeZoneId,
=======
              direction: directionNow,
>>>>>>> cursor/scanner-terror-ux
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

<<<<<<< HEAD
  const setZoneId = useCallback((value: string) => {
    setZoneIdState(value);
    zoneIdRef.current = value;
    writeZoneId(value);
  }, []);

  const setDirection = useCallback((value: 'ENTRY' | 'EXIT') => {
=======
  const setDirection = useCallback((value: ScanDirection) => {
>>>>>>> cursor/scanner-terror-ux
    setDirectionState(value);
    directionRef.current = value;
    writeDirection(value);
  }, []);

  const flipDirection = useCallback(() => {
    setDirection(directionRef.current === 'EXIT' ? 'ENTRY' : 'EXIT');
  }, [setDirection]);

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
    flipDirection,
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
