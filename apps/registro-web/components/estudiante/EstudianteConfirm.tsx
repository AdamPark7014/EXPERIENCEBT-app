'use client';

import Link from 'next/link';
import { BadgePreview } from '@/components/BadgePreview';
import { CANJE_LEYENDA_BOCETO } from '@/lib/canje';
import { fullName, type EstudianteFormData } from './types';

type EstudianteConfirmProps = {
  data: EstudianteFormData;
  qrDataUrl?: string;
};

export function EstudianteConfirm({ data, qrDataUrl }: EstudianteConfirmProps) {
  return (
    <div className="confirm">
      <h2 className="section-title">¡Listo! Registro enviado</h2>
      <p className="lede">
        Revisa tu correo en <strong>{data.email}</strong>: ahí encontrarás el
        enlace para confirmar y recibir tu boleto digital con código QR.
      </p>

      <div className="confirm__badge">
        <BadgePreview
          kind="estudiante"
          nombre={fullName(data)}
          empresa={data.institucionEducativa}
          cargo={data.grado}
          qrDataUrl={qrDataUrl}
        />
      </div>

      <p className="leyenda" role="note">
        {CANJE_LEYENDA_BOCETO}
      </p>

      <div className="actions">
        <Link href="/" className="btn btn-ghost">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
