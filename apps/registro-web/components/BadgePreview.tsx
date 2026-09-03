import { BrandMark } from './BrandMark';

export type BadgeKind = 'empresa' | 'estudiante';

type BadgePreviewProps = {
  kind: BadgeKind;
  nombre: string;
  empresa?: string;
  cargo?: string;
  qrDataUrl?: string;
};

const KIND_LABEL: Record<BadgeKind, string> = {
  empresa: 'Empresa',
  estudiante: 'Estudiante',
};

export function BadgePreview({
  kind,
  nombre,
  empresa,
  cargo,
  qrDataUrl,
}: BadgePreviewProps) {
  return (
    <article
      className={`badge-preview badge-preview--${kind}`}
      aria-label={`Vista previa de gafete — ${KIND_LABEL[kind]}`}
    >
      <header className="badge-preview__header">
        <BrandMark className="badge-preview__brand" size={24} />
        <span className="badge-preview__kind">{KIND_LABEL[kind]}</span>
      </header>

      <div className="badge-preview__qr">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qrDataUrl} alt="Código QR del gafete" />
        ) : (
          <div className="badge-preview__qr-placeholder" aria-hidden>
            QR
          </div>
        )}
      </div>

      <div className="badge-preview__fields">
        <p className="badge-preview__nombre">{nombre || '—'}</p>
        {empresa ? <p className="badge-preview__meta">{empresa}</p> : null}
        {cargo ? <p className="badge-preview__meta">{cargo}</p> : null}
      </div>
    </article>
  );
}
