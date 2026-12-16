'use client';

import { Input } from '@boletera/ui';
import type { Attendee, CheckoutBuyerFields } from '@boletera/shared';
import styles from './checkout.module.scss';

/**
 * Datos por boleto que pide el evento (panel → Ventas → Venta y compra).
 * Un bloque por boleto; el primero se llena con el nombre del comprador para ahorrar un paso.
 */
export function AttendeeFields({
  fields,
  value,
  errors,
  disabled,
  onChange,
}: {
  fields: CheckoutBuyerFields;
  value: Attendee[];
  /** `${boleto}:${campo}` → mensaje */
  errors: Record<string, string>;
  disabled?: boolean;
  onChange: (index: number, patch: Partial<Attendee>) => void;
}) {
  if (!value.length) return null;
  return (
    <fieldset className={styles.attendees} disabled={disabled}>
      <legend>Datos de cada boleto</legend>
      <p className={styles.attendeesLead}>
        El organizador los pide para la entrada.
        {fields.holderId ? ' Lleve la identificación el día del evento.' : ''}
      </p>
      {value.map((a, i) => (
        <div key={i} className={styles.attendeeCard}>
          <p className={styles.attendeeTitle}>Boleto {i + 1}</p>
          <div className={styles.fieldGrid}>
            {fields.holderName && (
              <Input
                id={`attendee-${i}-name`}
                label="Nombre del titular"
                value={a.name}
                autoComplete={i === 0 ? 'name' : 'off'}
                requiredMark
                error={errors[`${i}:name`]}
                onChange={(e) => onChange(i, { name: e.target.value })}
              />
            )}
            {fields.holderId && (
              <Input
                id={`attendee-${i}-id`}
                label="INE o pasaporte"
                value={a.idNumber}
                autoCapitalize="characters"
                requiredMark
                hint="Clave de elector o número de pasaporte."
                error={errors[`${i}:idNumber`]}
                onChange={(e) => onChange(i, { idNumber: e.target.value })}
              />
            )}
            {fields.questions.map((q, qi) => (
              <Input
                key={qi}
                id={`attendee-${i}-q${qi}`}
                label={q.label}
                value={a.answers[qi] ?? ''}
                requiredMark={q.required}
                error={errors[`${i}:answers.${qi}`]}
                onChange={(e) => {
                  const answers = [...a.answers];
                  answers[qi] = e.target.value;
                  onChange(i, { answers });
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
