'use client';

import { BadgePreview } from '@/components/BadgePreview';
import { fullName, type EstudianteFormData } from './types';

type EstudianteReviewProps = {
  data: EstudianteFormData;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-row">
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

export function EstudianteReview({
  data,
  submitting,
  error,
  onBack,
  onConfirm,
}: EstudianteReviewProps) {
  return (
    <div className="review" aria-busy={submitting || undefined}>
      <h2 className="section-title">Revisa tu registro</h2>
      <p className="lede">
        Confirma que los datos sean correctos. Así aparecerán en tu gafete.
      </p>

      <div className="review__layout">
        <dl className="summary">
          <Row label="Email" value={data.email} />
          <Row label="Nombre" value={data.nombre} />
          <Row label="Apellido paterno" value={data.apellidoPaterno} />
          <Row label="Teléfono" value={data.telefono} />
          <Row label="Institución educativa" value={data.institucionEducativa} />
          <Row label="Grado" value={data.grado} />
        </dl>

        <div className="review__badge">
          <BadgePreview
            kind="estudiante"
            nombre={fullName(data)}
            cargo={data.grado}
            empresa={data.institucionEducativa}
          />
        </div>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onBack}
          disabled={submitting}
        >
          Regresar
        </button>
        <button
          type="button"
          className="btn btn-primary btn-estudiante"
          onClick={onConfirm}
          disabled={submitting}
          aria-busy={submitting}
        >
          {submitting ? 'Enviando…' : 'Enviar registro'}
        </button>
      </div>

      {submitting ? (
        <p className="sr-only" aria-live="polite">
          Enviando registro, espera por favor.
        </p>
      ) : null}
    </div>
  );
}
