import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './ProgressSteps.module.scss';

export type ProgressStepStatus = 'todo' | 'current' | 'done';

export type ProgressStep = {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  /** Fuerza el estado. Si se omite, se deriva de `currentId` / índice. */
  status?: ProgressStepStatus;
};

export interface ProgressStepsProps extends HTMLAttributes<HTMLElement> {
  steps: readonly ProgressStep[];
  /** Id del paso activo. Los anteriores quedan `done`, los siguientes `todo`. */
  currentId?: string;
  /** Densidad. `sm` para POS / drawers. */
  size?: 'sm' | 'md';
  /** Etiqueta accesible del nav. */
  label?: string;
}

/**
 * Indicador numerado de flujo (crear evento, elegir horario, cobrar).
 * Un solo job visible: dónde estás y qué falta.
 */
export function ProgressSteps({
  steps,
  currentId,
  size = 'md',
  label = 'Progreso',
  className,
  ...rest
}: ProgressStepsProps) {
  const currentIndex = currentId
    ? Math.max(
        0,
        steps.findIndex((step) => step.id === currentId),
      )
    : 0;

  return (
    <nav className={cx(styles.steps, styles[size], className)} aria-label={label} {...rest}>
      <ol className={styles.list}>
        {steps.map((step, index) => {
          const derived: ProgressStepStatus =
            index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'todo';
          const status = step.status ?? derived;
          return (
            <li
              key={step.id}
              className={cx(styles.item, styles[status])}
              aria-current={status === 'current' ? 'step' : undefined}
            >
              <span className={styles.index} aria-hidden="true">
                {status === 'done' ? '✓' : index + 1}
              </span>
              <span className={styles.copy}>
                <span className={styles.label}>{step.label}</span>
                {step.description ? (
                  <span className={styles.description}>{step.description}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
