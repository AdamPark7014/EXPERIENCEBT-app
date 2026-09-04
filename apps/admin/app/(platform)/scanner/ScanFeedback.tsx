'use client';

import { formatScanDuration, SLOW_SCAN_LATENCY_MS } from './format';
import type { PresenceState, ScanDenyKind, ScanDirection, ScanVerdict } from './types';
import styles from './scanner.module.scss';

export type FeedbackState = {
  verdict: ScanVerdict | 'idle';
  title: string;
  detail: string;
  code?: string;
  direction?: ScanDirection;
  presence?: PresenceState;
  denyKind?: ScanDenyKind;
  /** RTT del último escaneo; chip breve bajo el resultado. */
  latencyMs?: number;
};

type Props = {
  feedback: FeedbackState;
  /** Larger outdoor/PDA copy. */
  massive?: boolean;
};

function verdictLabel(feedback: FeedbackState): string | null {
  if (feedback.verdict === 'pending') return 'Validando';
  if (feedback.verdict === 'approved') {
    return feedback.direction === 'EXIT' ? 'Salida OK' : 'Entrada OK';
  }
  if (feedback.verdict === 'rejected') {
    if (feedback.denyKind === 'already_inside') return 'Bloqueado · ya dentro';
    if (feedback.denyKind === 'not_inside') return 'Bloqueado · no dentro';
    return 'Denegado';
  }
  if (feedback.verdict === 'queued') return 'Sin confirmar · en cola';
  return null;
}

function presenceLabel(presence: PresenceState | undefined): string | null {
  if (presence === 'inside') return 'Estado: DENTRO';
  if (presence === 'outside') return 'Estado: FUERA';
  return null;
}

/** Banner de resultado con región live para lectores de pantalla. */
export function ScanFeedback({ feedback, massive = false }: Props) {
  const loudDeny = feedback.verdict === 'rejected' && feedback.denyKind === 'already_inside';
  const exitOk = feedback.verdict === 'approved' && feedback.direction === 'EXIT';

  const toneClass =
    feedback.verdict === 'approved'
      ? exitOk
        ? styles.feedbackOkExit
        : styles.feedbackOkEntry
      : feedback.verdict === 'rejected'
        ? loudDeny
          ? styles.feedbackDenyLoud
          : styles.feedbackBad
        : feedback.verdict === 'queued'
          ? styles.feedbackQueued
          : feedback.verdict === 'pending'
            ? styles.feedbackPending
            : styles.feedbackIdle;

  const label = verdictLabel(feedback);
  const presence = presenceLabel(feedback.presence);
  const duration =
    typeof feedback.latencyMs === 'number' ? formatScanDuration(feedback.latencyMs) : '';
  const slow = typeof feedback.latencyMs === 'number' && feedback.latencyMs > SLOW_SCAN_LATENCY_MS;

  return (
    <div
      className={`${styles.feedback} ${toneClass} ${massive ? styles.feedbackMassive : ''}`}
      role="status"
      aria-live="assertive"
      aria-atomic="true"
      data-verdict={feedback.verdict}
    >
      {label ? <p className={styles.feedbackLabel}>{label}</p> : null}
      <p className={styles.feedbackTitle}>{feedback.title}</p>
      {feedback.detail ? <p className={styles.feedbackDetail}>{feedback.detail}</p> : null}
      {presence ? (
        <p className={styles.feedbackPresence} data-presence={feedback.presence}>
          {presence}
        </p>
      ) : null}
      {feedback.code ? <code className={styles.feedbackCode}>{feedback.code}</code> : null}
      {duration ? (
        <p
          className={`${styles.latencyChip} ${slow ? styles.latencyChipSlow : ''}`}
          data-slow={slow ? 'true' : undefined}
        >
          <span className={styles.latencyChipValue}>{duration}</span>
          {slow ? <span className={styles.latencyChipWarn}>red lenta</span> : null}
        </p>
      ) : null}
    </div>
  );
}
