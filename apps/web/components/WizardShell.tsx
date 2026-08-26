import type { ReactNode } from 'react';

export type WizardStep = {
  id: string;
  label: string;
};

type WizardShellProps = {
  steps: WizardStep[];
  currentStepId: string;
  children: ReactNode;
  className?: string;
};

export function WizardShell({
  steps,
  currentStepId,
  children,
  className,
}: WizardShellProps) {
  const currentIndex = steps.findIndex((s) => s.id === currentStepId);
  const current = currentIndex >= 0 ? steps[currentIndex] : undefined;

  return (
    <div className={['wizard-shell', className].filter(Boolean).join(' ')}>
      <ol className="wizard-steps" aria-label="Progreso del registro">
        {steps.map((step, index) => {
          const state =
            index < currentIndex
              ? 'is-done'
              : index === currentIndex
                ? 'is-active'
                : '';

          return (
            <li
              key={step.id}
              className={['wizard-step', state].filter(Boolean).join(' ')}
              aria-current={index === currentIndex ? 'step' : undefined}
            >
              <span className="wizard-step__index" aria-hidden>
                {index < currentIndex ? '✓' : index + 1}
              </span>
              <span className="wizard-step__label">{step.label}</span>
            </li>
          );
        })}
      </ol>

      {current ? (
        <p className="sr-only" aria-live="polite">
          Paso {currentIndex + 1} de {steps.length}: {current.label}
        </p>
      ) : null}

      <div className="wizard-shell__body">{children}</div>
    </div>
  );
}
