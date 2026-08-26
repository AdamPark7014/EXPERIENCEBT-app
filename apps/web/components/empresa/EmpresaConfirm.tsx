'use client';

import { BadgePreview } from '@/components/BadgePreview';
import { CANJE_LEYENDA_BOCETO } from '@/lib/canje';
import { EmpresaFormData, fullName } from './types';

type EmpresaConfirmProps = {
  data: EmpresaFormData;
};

export function EmpresaConfirm({ data }: EmpresaConfirmProps) {
  const nombreCompleto = fullName(data);

  return (
    <div className="confirm">
      <h2 className="section-title">¡Listo! Registro enviado</h2>
      <p className="lede">
        Revisa tu correo: ahí encontrarás el enlace para confirmar y recibir tu
        boleto digital con código QR.
      </p>

      <div className="confirm__badge">
        <BadgePreview
          kind="empresa"
          nombre={nombreCompleto}
          empresa={data.empresa}
          cargo={
            data.posicionEmpresa === 'Otro' && data.posicionOtro
              ? data.posicionOtro
              : data.posicionEmpresa
          }
        />
      </div>

      <p className="leyenda" role="note">
        {CANJE_LEYENDA_BOCETO}
      </p>
    </div>
  );
}
