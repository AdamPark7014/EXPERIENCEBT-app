'use client';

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
  latencyMs?: number;
};

type Props = {
  feedback: FeedbackState;
  /** SPEED: solo título + código; sin labels largos. */
  compact?: boolean;
};

function verdictLabel(feedback: FeedbackState): string | null {
  if (feedback.verdict === 'approved') {
    return feedback.direction === 'EXIT' ? 'Salió' : 'Entró';
  }
  if (feedback.verdict === 'rejected') {
    if (feedback.denyKind === 'already_inside') return 'Ya está dentro: marca su salida primero';
    if (feedback.denyKind === 'not_inside') return 'Ya está fuera';
    return 'Denegado';
  }
  if (feedback.verdict === 'queued') return 'En cola';
  return null;
}

function presenceLabel(presence: PresenceState | undefined): string | null {
  if (presence === 'inside') return 'Dentro';
  if (presence === 'outside') return 'Fuera';
  return null;
}

/** Banner de resultado con región live para lectores de pantalla. */
export function ScanFeedback({ feedback, compact = false }: Props) {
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
          : styles.feedbackIdle;

  const label = compact ? null : verdictLabel(feedback);
  const presence = compact ? null : presenceLabel(feedback.presence);

  return (
    <div
      className={`${styles.feedback} ${compact ? styles.feedbackCompact : ''} ${toneClass}`}
      role="status"
      aria-live="assertive"
      aria-atomic="true"
    >
      {label ? <p className={styles.feedbackLabel}>{label}</p> : null}
      <p className={styles.feedbackTitle}>{feedback.title}</p>
      {!compact && feedback.detail ? (
        <p className={styles.feedbackDetail}>{feedback.detail}</p>
      ) : null}
      {compact && feedback.detail && feedback.verdict !== 'idle' ? (
        <p className={styles.feedbackDetail}>{feedback.detail}</p>
      ) : null}
      {presence ? (
        <p className={styles.feedbackPresence} data-presence={feedback.presence}>
          {presence}
        </p>
      ) : null}
      {feedback.code ? <code className={styles.feedbackCode}>{feedback.code}</code> : null}
    </div>
  );
}
