'use client';

import { BadgePreview } from '@/components/BadgePreview';
import { EmpresaFormData, fullName } from './types';

type EmpresaReviewProps = {
  data: EmpresaFormData;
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

export function EmpresaReview({
  data,
  submitting,
  error,
  onBack,
  onConfirm,
}: EmpresaReviewProps) {
  const nombreCompleto = fullName(data);
  const posicion =
    data.posicionEmpresa === 'Otro' && data.posicionOtro
      ? `Otro — ${data.posicionOtro}`
      : data.posicionEmpresa;

  return (
    <div className="review" aria-busy={submitting || undefined}>
      <h2 className="section-title">Revisa tu registro</h2>
      <p className="lede">
        Confirma que los datos sean correctos. Así aparecerán en tu gafete.
      </p>

      <div className="review__layout">
        <dl className="summary">
          <Row label="Email" value={data.email} />
          <Row label="Nombre" value={nombreCompleto} />
          <Row label="Empresa" value={data.empresa} />
          <Row label="Teléfono" value={data.telefono} />
          <Row label="Ciudad" value={data.ciudad} />
          <Row label="Estado" value={data.estado} />
          <Row label="Posición" value={posicion} />
          <Row label="Área de responsabilidad" value={data.areaResponsabilidad} />
          <Row
            label="Áreas de interés"
            value={data.productosInteres.join(', ')}
          />
        </dl>

        <div className="review__badge">
          <BadgePreview
            kind="empresa"
            nombre={nombreCompleto}
            empresa={data.empresa}
            cargo={posicion}
          />
        </div>
      </div>

      {error ? <p className="form-error" role="alert">{error}</p> : null}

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
          className="btn btn-primary btn-empresa"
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
