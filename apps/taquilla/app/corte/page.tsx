'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { marcaImpresa } from '@/lib/surface-brand';
import {
  clearTaquillaSession,
  getTaquillaToken,
  getTaquillaUser,
  getTerminalLabel,
} from '@/lib/auth';
import { CashCountPad } from '@/components/CashCountPad';
import { PosShell } from '@/components/PosShell';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { getQueueSize, QUEUE_EVENT } from '@/lib/offline-queue';
import {
  addCashDrop,
  cashVarianceCentavos,
  clearCloseIntent,
  endSession,
  fetchSessionSummary,
  findOpenShift,
  formatMxn,
  getCashierId,
  getCloseIntent,
  getOpeningCash,
  getSessionId,
  handoffShift,
  parseMoneyInput,
  resumeShift,
  retryCloseIntent,
  SESSION_KEY,
  type Centavos,
  type CloseIntentState,
  type OpenShift,
  type SessionSummary,
} from '@/lib/pos';
import {
  acknowledgeAlreadySentClose,
  classifyCloseRecovery,
} from './_lib/close-guard';
import {
  classifyMethod,
  formatDateTimeMx,
  methodLabel,
  needsManagerPin,
  pesosFromCentavos,
  varianceKind,
  varianceLabel,
  type MethodBucket,
  type VarianceKind,
} from './_lib/format';
import styles from './corte.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

type ClosedSessionReport = Partial<SessionSummary> & {
  closingCashCounted?: number;
  variance?: number;
  endTime?: string;
};

type RecoveryUi =
  | { kind: 'none' }
  | { kind: 'already_sent' }
  | { kind: 'retry'; intent: CloseIntentState };

function toClosedReport(data: Record<string, unknown>): ClosedSessionReport {
  return data as ClosedSessionReport;
}

function asPrintable(data: SessionSummary | ClosedSessionReport): ClosedSessionReport {
  return data;
}

export default function CortePage() {
  const router = useRouter();
  const { online } = useOnlineStatus();
  const countedInputId = useId();
  const pinInputId = useId();
  const dropInputId = useId();
  const handoffInputId = useId();
  const closeSectionRef = useRef<HTMLElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const inFlightRef = useRef(false);

  // La caja se lee del navegador después de pintar: leerla al pintar rompía la hidratación.
  const [terminalLabel, setTerminalLabel] = useState('');
  const [cashierName, setCashierName] = useState('');
  useEffect(() => {
    setTerminalLabel(getTerminalLabel());
    // Al cajero se le dice su nombre, no su id interno.
    const u = getTaquillaUser();
    const full = [u?.firstName, u?.lastName].filter(Boolean).join(' ');
    setCashierName(full || u?.email || getCashierId() || '');
  }, []);
  const [report, setReport] = useState<SessionSummary | null>(null);
  const [reportStatus, setReportStatus] = useState<'loading' | 'ready' | 'error' | 'empty'>('loading');
  const [counted, setCounted] = useState('');
  const [loading, setLoading] = useState(false);
  const [closed, setClosed] = useState(false);
  const [closedReport, setClosedReport] = useState<ClosedSessionReport | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dropAmount, setDropAmount] = useState('');
  const [dropNote, setDropNote] = useState('');
  const [managerPin, setManagerPin] = useState('');
  const [handoffCashier, setHandoffCashier] = useState('');
  const [pendingSales, setPendingSales] = useState(0);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [auditNote, setAuditNote] = useState('');
  const [recovery, setRecovery] = useState<RecoveryUi>({ kind: 'none' });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const [leftOpen, setLeftOpen] = useState<OpenShift | null>(null);
  const loadReport = useCallback(() => {
    const sessionId = getSessionId();
    if (!sessionId) {
      setReport(null);
      // Antes de decir «no hay turno» se busca el que dejó abierto en otro equipo: Inicio sí lo enseñaba y aquí no.
      setReportStatus('loading');
      void findOpenShift().then((shift) => {
        setLeftOpen(shift);
        setReportStatus('empty');
      });
      return;
    }
    setReportStatus('loading');
    fetchSessionSummary(sessionId)
      .then((summary) => {
        setReport(summary);
        setReportStatus('ready');
      })
      .catch(() => {
        setReport(null);
        setReportStatus('error');
      });
  }, []);

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
  }, [router]);

  useEffect(() => {
    const classified = classifyCloseRecovery(getCloseIntent(), getSessionId());
    if (classified.kind === 'already_sent') {
      setRecovery({ kind: 'already_sent' });
      setClosed(true);
      acknowledgeAlreadySentClose();
      showToast('El corte ya se había enviado');
      return;
    }
    if (classified.kind === 'retry') {
      setRecovery({ kind: 'retry', intent: classified.intent });
      setCounted(classified.intent.closingCashCounted.toFixed(2));
      setManagerPin(classified.intent.managerPin ?? '');
      setConfirmingClose(true);
      showToast('Hay un cierre pendiente. Puedes reintentarlo.');
    }
  }, [showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    const refreshQueue = () => {
      void getQueueSize().then(setPendingSales);
    };
    refreshQueue();
    window.addEventListener(QUEUE_EVENT, refreshQueue);
    window.addEventListener('online', refreshQueue);
    window.addEventListener('offline', refreshQueue);
    return () => {
      window.removeEventListener(QUEUE_EVENT, refreshQueue);
      window.removeEventListener('online', refreshQueue);
      window.removeEventListener('offline', refreshQueue);
    };
  }, [online]);

  const printCorte = useCallback(
    (data: SessionSummary | ClosedSessionReport) => {
      const printable = asPrintable(data);
      const lines = [
        `CORTE DE CAJA — ${marcaImpresa().printHeader}`,
        `Terminal: ${getTerminalLabel()}`,
        `Cajero: ${cashierName || '—'}`,
        `Inicio: ${formatDateTimeMx(printable.startTime)}`,
        `Fin: ${formatDateTimeMx(printable.endTime ?? new Date().toISOString())}`,
        '',
        `Transacciones: ${printable.totalTransactions ?? '—'}`,
        `Total ventas: ${printable.totalRevenue != null ? formatMxn(printable.totalRevenue) : '—'}`,
        `Fondo inicial: ${printable.openingCash != null ? formatMxn(printable.openingCash) : '—'}`,
        `Ventas efectivo: ${printable.cashSales != null ? formatMxn(printable.cashSales) : '—'}`,
        `Ventas tarjeta: ${printable.cardSales != null ? formatMxn(printable.cardSales) : '—'}`,
        `Cortesías: ${printable.compCount ?? 0}`,
        (printable.voidCount ?? 0) > 0
          ? `Ventas anuladas: ${printable.voidCount} por ${formatMxn(printable.voidTotal ?? 0)}`
          : '',
        `Retiros: ${formatMxn(printable.dropsTotal ?? 0)}`,
        ...(printable.cashDrops ?? []).map(
          (drop) => `  ${formatDateTimeMx(drop.at)}  ${formatMxn(drop.amount)}${drop.note && drop.note !== 'Retiro de efectivo' ? `  ${drop.note}` : ''}`,
        ),
        (printable.cashRefunds ?? 0) > 0
          ? `Devoluciones de turnos anteriores: ${formatMxn(printable.cashRefunds ?? 0)}`
          : '',
        `Esperado en caja: ${printable.expectedCash != null ? formatMxn(printable.expectedCash) : '—'}`,
        printable.closingCashCounted != null
          ? `Contado: ${formatMxn(printable.closingCashCounted)}`
          : '',
        printable.variance != null ? `Diferencia: ${formatMxn(printable.variance)}` : '',
        '',
        auditNote.trim() ? `Nota: ${auditNote.trim()}` : '',
        'Desglose por método',
        ...Object.entries(printable.byMethod ?? {}).map(
          ([method, amount]) => `${methodLabel(method)}: ${formatMxn(amount)}`,
        ),
      ].filter(Boolean);

      const popup = window.open('', '_blank', 'width=360,height=640');
      if (!popup) {
        showToast('Permite ventanas emergentes para imprimir el corte');
        return;
      }
      try {
        popup.document.write(
          `<pre style="font-family:ui-monospace,monospace;font-size:12px;padding:16px">${lines.join('\n')}</pre>`,
        );
        popup.document.close();
        popup.focus();
        popup.print();
      } catch {
        showToast('No se pudo preparar la impresión del corte');
      }
    },
    [auditNote, cashierName, showToast],
  );

  const exportCorte = useCallback(
    (data: SessionSummary | ClosedSessionReport) => {
      const printable = asPrintable(data);
      const rows: Array<[string, string]> = [
        ['Campo', 'Valor'],
        ['Caja', getTerminalLabel()],
        ['Cajero', cashierName],
        ['Inicio', formatDateTimeMx(printable.startTime)],
        ['Fin', printable.endTime ? formatDateTimeMx(printable.endTime) : 'Turno abierto'],
        [
          'Ventas hechas',
          printable.totalTransactions != null ? String(printable.totalTransactions) : '',
        ],
        ['Total vendido', printable.totalRevenue != null ? String(printable.totalRevenue) : ''],
        ['Fondo inicial', printable.openingCash != null ? String(printable.openingCash) : ''],
        ['Ventas en efectivo', printable.cashSales != null ? String(printable.cashSales) : ''],
        ['Ventas con tarjeta', printable.cardSales != null ? String(printable.cardSales) : ''],
        ['Cortesías', String(printable.compCount ?? 0)],
        ['Ventas anuladas', String(printable.voidCount ?? 0)],
        ['Total anulado', String(printable.voidTotal ?? 0)],
        ['Retiros', String(printable.dropsTotal ?? 0)],
        ['Devoluciones de turnos anteriores', String(printable.cashRefunds ?? 0)],
        ['Efectivo esperado', printable.expectedCash != null ? String(printable.expectedCash) : ''],
        [
          'Efectivo contado',
          printable.closingCashCounted != null ? String(printable.closingCashCounted) : '',
        ],
        ['Diferencia', printable.variance != null ? String(printable.variance) : ''],
        ['Nota del corte', auditNote.trim()],
      ];
      Object.entries(printable.byMethod ?? {}).forEach(([method, amount]) => {
        rows.push([`Pagado con ${methodLabel(method)}`, String(amount)]);
      });

      const csv = rows
        .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
        .join('\r\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `corte-${getTerminalLabel()}-${new Date().toLocaleDateString('en-CA')}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      showToast('Corte descargado');
    },
    [auditNote, cashierName, showToast],
  );

  const applyClosedResult = useCallback(
    (data: ClosedSessionReport) => {
      setClosedReport(data);
      if (report) setReport({ ...report, ...data, recentSales: report.recentSales });
      setClosed(true);
      setConfirmingClose(false);
      setRecovery({ kind: 'none' });
      // SESSION_KEY is cleared by endSession/retryCloseIntent only after server confirm;
      // keep local remove as a post-success belt-and-suspenders step.
      localStorage.removeItem(SESSION_KEY);
      clearCloseIntent();
      printCorte(data);
    },
    [printCorte, report],
  );

  const closeShift = useCallback(async () => {
    if (inFlightRef.current || loading || closed) return;

    const sessionId = getSessionId();
    if (!sessionId) {
      showToast('No hay un turno abierto en esta caja.');
      return;
    }

    const countedCentavos = parseMoneyInput(counted);
    if (countedCentavos === null || countedCentavos < 0n) {
      showToast('Primero cuenta el efectivo de la caja');
      return;
    }

    if (!online || pendingSales > 0) {
      showToast('Sincroniza las ventas pendientes antes de cerrar el turno');
      return;
    }

    const expected = report?.expectedCash ?? getOpeningCash();
    const variance = cashVarianceCentavos(pesosFromCentavos(countedCentavos), expected);
    if (needsManagerPin(variance) && !managerPin.trim()) {
      showToast('PIN de gerente requerido: diferencia mayor a $50.00');
      return;
    }

    const countedPesos = pesosFromCentavos(countedCentavos);
    inFlightRef.current = true;
    setLoading(true);
    try {
      // endSession persists close intent before the network call.
      const data = toClosedReport(
        await endSession(sessionId, countedPesos, managerPin || undefined, auditNote.trim() || undefined),
      );
      applyClosedResult(data);
      showToast('Turno cerrado correctamente');
    } catch (e) {
      setRecovery({
        kind: 'retry',
        intent: getCloseIntent() ?? {
          sessionId,
          closingCashCounted: countedPesos,
          managerPin: managerPin || undefined,
          startedAt: new Date().toISOString(),
          status: 'failed',
          error: apiErrorMessage(e, 'No se pudo cerrar el turno'),
        },
      });
      showToast(apiErrorMessage(e, 'No se pudo cerrar el turno. Vuelve a intentarlo.'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [
    applyClosedResult,
    auditNote,
    closed,
    counted,
    loading,
    managerPin,
    online,
    pendingSales,
    report?.expectedCash,
    showToast,
  ]);

  /** Primer paso del cierre: sin conteo no se avanza; con conteo se enseña el resumen a confirmar. */
  const askClose = useCallback(() => {
    if (closed || loading) return;
    if (!counted.trim()) {
      showToast('Primero cuenta el efectivo de la caja');
      document.getElementById('arqueo-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setConfirmingClose(true);
    window.setTimeout(() => {
      closeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      confirmBtnRef.current?.focus();
    }, 0);
  }, [closed, counted, countedInputId, loading, showToast]);

  const retryPendingClose = useCallback(async () => {
    if (inFlightRef.current || loading) return;
    if (!online || pendingSales > 0) {
      showToast('Sincroniza las ventas pendientes antes de reintentar el cierre');
      return;
    }

    inFlightRef.current = true;
    setLoading(true);
    try {
      const data = toClosedReport(await retryCloseIntent());
      applyClosedResult(data);
      showToast('Cierre recuperado correctamente');
    } catch (e) {
      showToast(apiErrorMessage(e, 'No se pudo reintentar el cierre'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [applyClosedResult, loading, online, pendingSales, showToast]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        if (e.key === 'Escape') {
          e.preventDefault();
          target.blur();
        }
        return;
      }
      if (e.key === 'F12' && !closed) {
        e.preventDefault();
        if (!confirmingClose) {
          askClose();
          return;
        }
        void closeShift();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [askClose, closeShift, closed, confirmingClose]);

  async function doHandoff() {
    if (inFlightRef.current || loading || closed) return;
    const countedCentavos = parseMoneyInput(counted);
    if (!handoffCashier.trim()) {
      showToast('Indica el usuario o correo del cajero entrante');
      return;
    }
    if (countedCentavos === null || countedCentavos < 0n) {
      showToast('Primero cuenta el efectivo de la caja');
      return;
    }
    if (!online || pendingSales > 0) {
      showToast('Sincroniza las ventas pendientes antes de entregar el turno');
      return;
    }

    const expected = report?.expectedCash ?? getOpeningCash();
    const variance = cashVarianceCentavos(pesosFromCentavos(countedCentavos), expected);
    if (needsManagerPin(variance) && !managerPin.trim()) {
      showToast('PIN de gerente requerido: diferencia mayor a $50.00');
      return;
    }

    const countedPesos = pesosFromCentavos(countedCentavos);
    inFlightRef.current = true;
    setLoading(true);
    try {
      const data = await handoffShift({
        toCashierId: handoffCashier.trim(),
        closingCashCounted: countedPesos,
        openingCash: countedPesos,
        managerPin: managerPin || undefined,
        note: auditNote.trim() || undefined,
      });
      setClosedReport(toClosedReport(data.closed));
      setClosed(true);
      setRecovery({ kind: 'none' });
      clearCloseIntent();
      // Quien entra abre con su propia cuenta: antes se seguía vendiendo con la sesión de quien se fue.
      const terminal = getTerminalLabel();
      clearTaquillaSession();
      const quien = new URLSearchParams({
        relevo: data.cashier?.name ?? '',
        correo: data.cashier?.email ?? handoffCashier.trim(),
        terminal,
      });
      router.replace(`/login?${quien.toString()}`);
    } catch (e) {
      showToast(apiErrorMessage(e, 'No se pudo entregar el turno'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  async function registerDrop() {
    // Dos toques seguidos registraban el retiro dos veces.
    if (inFlightRef.current) return;
    const amountCents = parseMoneyInput(dropAmount);
    if (amountCents === null || amountCents <= 0n) {
      showToast('Escribe cuánto retiras');
      return;
    }
    inFlightRef.current = true;
    setLoading(true);
    try {
      const summary = await addCashDrop(pesosFromCentavos(amountCents), dropNote.trim() || 'Retiro de efectivo');
      setReport(summary);
      setDropAmount('');
      setDropNote('');
      setReportStatus('ready');
      showToast('Retiro registrado');
    } catch (e) {
      showToast(apiErrorMessage(e, 'No se pudo registrar el retiro'));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  const expected = report?.expectedCash ?? getOpeningCash();
  const countedCentavos = parseMoneyInput(counted);

  const varianceCentavos: Centavos | null = useMemo(() => {
    if (closedReport?.variance != null && Number.isFinite(closedReport.variance)) {
      try {
        // Server-reported variance converted through integer centavos (no float subtract).
        return cashVarianceCentavos(closedReport.variance, 0);
      } catch {
        return null;
      }
    }
    if (countedCentavos === null || report == null) return null;
    return cashVarianceCentavos(pesosFromCentavos(countedCentavos), expected);
  }, [closedReport?.variance, countedCentavos, expected, report]);

  const kind: VarianceKind | null = varianceCentavos != null ? varianceKind(varianceCentavos) : null;
  const pinRequired = varianceCentavos != null ? needsManagerPin(varianceCentavos) : false;

  const methodGroups = useMemo(() => {
    const groups: Record<MethodBucket, number> = { CASH: 0, CARD: 0, COMP: 0, OTHER: 0 };
    if (!report?.byMethod) return groups;
    for (const [method, amount] of Object.entries(report.byMethod)) {
      groups[classifyMethod(method)] += Number(amount) || 0;
    }
    return groups;
  }, [report]);

  const syncBlocked = !online || pendingSales > 0;
  const canClose =
    Boolean(report) &&
    !closed &&
    !syncBlocked &&
    countedCentavos !== null &&
    countedCentavos >= 0n &&
    (!pinRequired || Boolean(managerPin.trim())) &&
    !loading;

  const varianceClass =
    kind === 'cuadrado'
      ? styles.varianceOk
      : kind === 'sobrante'
        ? styles.varianceSobrante
        : kind === 'faltante'
          ? styles.varianceFaltante
          : null;

  const exportSource = closedReport ?? report;

  return (
    <PosShell title="Corte de caja" backHref="/" size="md">
      {toast && (
        <p className={styles.toast} role="status" aria-live="polite">
          {toast}
        </p>
      )}

      {recovery.kind === 'already_sent' && (
        <div className={styles.recoveryBanner} role="status">
          <strong>El corte ya se había enviado</strong>
          <span>Tu turno quedó cerrado. Abre uno nuevo para seguir vendiendo.</span>
          <div className={styles.recoveryActions}>
            <Link href="/login" className={styles.secondaryBtn}>
              Abrir nuevo turno
            </Link>
            {exportSource && (
              <button type="button" className={styles.secondaryBtn} onClick={() => printCorte(exportSource)}>
                Reimprimir corte
              </button>
            )}
          </div>
        </div>
      )}

      {recovery.kind === 'retry' && !closed && (
        <div className={styles.recoveryBanner} role="status">
          <strong>Cierre pendiente de confirmar</strong>
          <span>
            Se guardó un intento de corte ({formatMxn(recovery.intent.closingCashCounted)}). Tu turno sigue abierto: vuelve a intentarlo, no se cierra dos veces.
          </span>
          <div className={styles.recoveryActions}>
            <button
              type="button"
              className={styles.closeBtn}
              disabled={loading || syncBlocked}
              onClick={() => void retryPendingClose()}
            >
              {loading ? 'Reintentando…' : 'Reintentar cierre'}
            </button>
          </div>
        </div>
      )}

      {syncBlocked && (online || reportStatus !== 'error') && (
        <div className={styles.degradedBanner} role="status">
          <strong>{online ? 'Ventas por enviar' : 'Sin conexión'}</strong>
          <span>
            {online
              ? 'Hay ventas que aún no llegan al servidor. El corte se habilita en cuanto se envíen o las resuelvas arriba.'
              : 'Puedes revisar el arqueo; cerrar o entregar el turno necesita conexión.'}
          </span>
        </div>
      )}

      {reportStatus === 'loading' && (
        <div className={styles.empty}>
          <p>Cargando resumen del turno…</p>
        </div>
      )}

      {reportStatus === 'error' && (
        <div className={styles.empty}>
          <p>{online ? 'No se pudo cargar el resumen del turno.' : 'El resumen del turno y el cierre necesitan conexión.'}</p>
          <button type="button" className={styles.secondaryBtn} onClick={loadReport}>
            Reintentar
          </button>
        </div>
      )}

      {reportStatus === 'empty' && recovery.kind === 'none' && (
        <div className={styles.empty}>
          {leftOpen ? (
            <>
              <h2>Tu turno sigue abierto en otro equipo</h2>
              <p>Tiene {formatMxn(leftOpen.openingCash)} de fondo. Continúalo aquí para contar el efectivo y cerrarlo.</p>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  resumeShift(leftOpen, getTaquillaUser()?.id ?? '');
                  loadReport();
                }}
              >
                Continuar mi turno
              </button>
            </>
          ) : (
            <>
              <h2>No hay turno abierto en esta caja</h2>
              <p>Ábrelo antes de tu primera venta; al terminar, aquí cuentas el efectivo y lo cierras.</p>
              <Link href="/" className={styles.secondaryBtn}>
                Abrir turno
              </Link>
            </>
          )}
        </div>
      )}

      {report && (
        <>
          <section className={styles.hero} aria-label="Totales del turno">
            <div>
              <p className={styles.heroLabel}>Total cobrado</p>
              <strong className={styles.heroTotal}>{formatMxn(report.totalRevenue)}</strong>
              <p className={styles.heroMeta}>
                {report.totalTransactions} {report.totalTransactions === 1 ? 'venta' : 'ventas'} · {cashierName || 'Cajero'} ·{' '}
                {terminalLabel || 'Caja'} · desde {formatDateTimeMx(report.startTime)}
              </p>
            </div>
            <dl className={styles.heroStats}>
              <div>
                <dt>Efectivo</dt>
                <dd>{formatMxn(report.cashSales)}</dd>
              </div>
              <div>
                <dt>Tarjeta</dt>
                <dd>{formatMxn(report.cardSales)}</dd>
              </div>
              {methodGroups.OTHER > 0 && (
                <div>
                  <dt>Otros</dt>
                  <dd>{formatMxn(methodGroups.OTHER)}</dd>
                </div>
              )}
              <div>
                <dt>Cortesías</dt>
                <dd>{report.compCount ?? 0}</dd>
              </div>
              {(report.voidCount ?? 0) > 0 && (
                <div>
                  <dt>{report.voidCount === 1 ? '1 venta anulada' : `${report.voidCount} ventas anuladas`}</dt>
                  <dd>{formatMxn(report.voidTotal ?? 0)}</dd>
                </div>
              )}
            </dl>
          </section>

          <div className={styles.grid}>
            {!closed && (
              <section className={styles.panel} aria-labelledby="arqueo-title">
                <h2 id="arqueo-title">Cuenta el efectivo</h2>
                <p className={styles.hint}>Billetes y monedas que hay en la caja, con el fondo incluido.</p>
                <CashCountPad
                  id={countedInputId}
                  value={counted}
                  onChange={(next) => {
                    setCounted(next);
                    setConfirmingClose(false);
                  }}
                  disabled={loading}
                />
              </section>
            )}

            <div className={styles.stack}>
              <section
                ref={closeSectionRef}
                className={styles.panel}
                aria-labelledby="cuadre-title"
                tabIndex={-1}
              >
                <h2 id="cuadre-title">{closed ? 'Turno cerrado' : 'Cuadre de caja'}</h2>
                <dl className={styles.ledger}>
                  <div>
                    <dt>Fondo inicial</dt>
                    <dd>{formatMxn(report.openingCash)}</dd>
                  </div>
                  <div>
                    <dt>Ventas en efectivo</dt>
                    <dd>+ {formatMxn(report.cashSales)}</dd>
                  </div>
                  {(report.dropsTotal ?? 0) > 0 && (
                    <div>
                      <dt>
                        Retiros ({report.cashDrops?.length ?? 1})
                      </dt>
                      <dd>− {formatMxn(report.dropsTotal ?? 0)}</dd>
                    </div>
                  )}
                  {(report.cashRefunds ?? 0) > 0 && (
                    <div>
                      <dt>Devoluciones de turnos anteriores</dt>
                      <dd>− {formatMxn(report.cashRefunds ?? 0)}</dd>
                    </div>
                  )}
                  <div className={styles.ledgerTotal}>
                    <dt>Debe haber</dt>
                    <dd>{formatMxn(report.expectedCash)}</dd>
                  </div>
                  <div className={styles.ledgerTotal}>
                    <dt>Contaste</dt>
                    <dd>
                      {closedReport?.closingCashCounted != null
                        ? formatMxn(closedReport.closingCashCounted)
                        : countedCentavos != null
                          ? formatMxn(countedCentavos)
                          : 'Sin contar'}
                    </dd>
                  </div>
                </dl>

                {varianceCentavos != null && kind && varianceClass && (
                  <p className={varianceClass} role="status" aria-live="polite">
                    <span>{kind === 'cuadrado' ? 'La caja cuadra' : varianceLabel(kind)}</span>
                    {kind !== 'cuadrado' && (
                      <strong>{formatMxn(varianceCentavos < 0n ? -varianceCentavos : varianceCentavos)}</strong>
                    )}
                  </p>
                )}

                {closed ? (
                  <Link href="/login" className={styles.closeBtn}>
                    Abrir nuevo turno
                  </Link>
                ) : (
                  <div className={styles.formStack}>
                    {pinRequired && (
                      <label className={styles.field} htmlFor={pinInputId}>
                        <span>PIN de gerente</span>
                        <input
                          id={pinInputId}
                          type="password"
                          value={managerPin}
                          onChange={(e) => setManagerPin(e.target.value)}
                          autoComplete="off"
                          inputMode="numeric"
                          aria-describedby={`${pinInputId}-help`}
                        />
                        <small id={`${pinInputId}-help`}>La diferencia pasa de $50: la autoriza tu gerente.</small>
                      </label>
                    )}
                    <label className={styles.field}>
                      <span>Nota del corte (opcional)</span>
                      <textarea
                        rows={2}
                        value={auditNote}
                        onChange={(e) => setAuditNote(e.target.value)}
                        placeholder="Qué pasó, quién estaba presente"
                      />
                    </label>

                    {!confirmingClose ? (
                      <button
                        type="button"
                        className={styles.closeBtn}
                        disabled={loading || syncBlocked}
                        onClick={askClose}
                      >
                        Cerrar turno <kbd>F12</kbd>
                      </button>
                    ) : (
                      <div className={styles.confirmBox} role="group" aria-label="Confirmar el cierre">
                        <p>
                          Cierras con <strong>{countedCentavos != null ? formatMxn(countedCentavos) : '—'}</strong> en caja.
                          Después de cerrar ya no se cambia.
                        </p>
                        <div className={styles.confirmActions}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => setConfirmingClose(false)}
                          >
                            Revisar
                          </button>
                          <button
                            ref={confirmBtnRef}
                            type="button"
                            className={styles.closeBtn}
                            disabled={!canClose}
                            onClick={() => void closeShift()}
                          >
                            {loading ? 'Cerrando…' : 'Sí, cerrar turno'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {!closed && (
                <details className={`${styles.panel} ${styles.handoff}`}>
                  <summary>Retirar efectivo de la caja</summary>
                  <div className={styles.inlineField}>
                    <label className={styles.field} htmlFor={dropInputId}>
                      <span>Cuánto retiras</span>
                      <input
                        id={dropInputId}
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={dropAmount}
                        onChange={(e) => setDropAmount(e.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <label className={styles.field}>
                      <span>Quién se lo lleva (opcional)</span>
                      <input
                        type="text"
                        maxLength={200}
                        placeholder="Ana, a la caja fuerte"
                        value={dropNote}
                        onChange={(e) => setDropNote(e.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void registerDrop()}
                      disabled={loading || !dropAmount.trim()}
                    >
                      Registrar retiro
                    </button>
                  </div>
                  {(report.cashDrops?.length ?? 0) > 0 && (
                    <ul className={styles.dropList}>
                      {report.cashDrops?.map((drop, index) => (
                        <li key={`${drop.at ?? 'retiro'}-${index}`}>
                          <span>
                            {formatDateTimeMx(drop.at)}
                            {drop.note && drop.note !== 'Retiro de efectivo' ? ` · ${drop.note}` : ''}
                          </span>
                          <strong>{formatMxn(drop.amount)}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              )}

              {!closed && (
                <details className={`${styles.panel} ${styles.handoff}`}>
                  <summary>Entregar el turno a otro cajero</summary>
                  <p className={styles.hint}>
                    Cierra tu turno con lo que contaste y abre otro a su nombre con ese mismo fondo. Pide el PIN de gerente.
                  </p>
                  <div className={styles.formStack}>
                    <label className={styles.field} htmlFor={handoffInputId}>
                      <span>Correo del cajero que entra</span>
                      <input
                        id={handoffInputId}
                        value={handoffCashier}
                        onChange={(e) => setHandoffCashier(e.target.value)}
                        placeholder="ana@correo.com"
                        autoComplete="off"
                        type="email"
                        inputMode="email"
                        autoCapitalize="off"
                        spellCheck={false}
                      />
                    </label>
                    {!pinRequired && (
                      <label className={styles.field}>
                        <span>PIN de gerente</span>
                        <input
                          type="password"
                          value={managerPin}
                          onChange={(e) => setManagerPin(e.target.value)}
                          autoComplete="off"
                          inputMode="numeric"
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={loading || syncBlocked || !handoffCashier.trim() || !managerPin.trim()}
                      onClick={() => void doHandoff()}
                    >
                      Entregar turno
                    </button>
                  </div>
                </details>
              )}

              {exportSource && (
                <div className={styles.actions}>
                  <button type="button" className={styles.secondaryBtn} onClick={() => printCorte(exportSource)}>
                    Imprimir corte
                  </button>
                  <button type="button" className={styles.secondaryBtn} onClick={() => exportCorte(exportSource)}>
                    Descargar para Excel
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </PosShell>
  );
}
