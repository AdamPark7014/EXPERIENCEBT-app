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
};

type Props = {
  feedback: FeedbackState;
};

function verdictLabel(feedback: FeedbackState): string | null {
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
export function ScanFeedback({ feedback }: Props) {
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

  const label = verdictLabel(feedback);
  const presence = presenceLabel(feedback.presence);

  return (
    <div
      className={`${styles.feedback} ${toneClass}`}
      role="status"
      aria-live="assertive"
      aria-atomic="true"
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
    </div>
  );
}
