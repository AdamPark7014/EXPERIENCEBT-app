'use client';

import { useState } from 'react';
import Link from 'next/link';
import { WizardShell } from '@/components/WizardShell';
import { PartnerHeader } from '@/components/PartnerHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { EmpresaForm } from '@/components/empresa/EmpresaForm';
import { EmpresaReview } from '@/components/empresa/EmpresaReview';
import { EmpresaConfirm } from '@/components/empresa/EmpresaConfirm';
import {
  EMPTY_EMPRESA_FORM,
  EmpresaFormData,
} from '@/components/empresa/types';
import { postJson } from '@/lib/api';
import {
  REGISTRATION_CLOSED_MESSAGE,
  allowNewRegistrations,
} from '@/lib/registrationsOpen';
import styles from './empresarios.module.scss';

type Step = 'form' | 'review' | 'confirm';

const STEPS = [
  { id: 'form', label: 'Datos' },
  { id: 'review', label: 'Revisar' },
  { id: 'confirm', label: 'Listo' },
];

export default function EmpresariosPage() {
  const registrationsOpen = allowNewRegistrations();
  const [step, setStep] = useState<Step>('form');
  const [data, setData] = useState<EmpresaFormData>(EMPTY_EMPRESA_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFormSubmit(next: EmpresaFormData) {
    if (!registrationsOpen) {
      setError(REGISTRATION_CLOSED_MESSAGE);
      return;
    }
    setData(next);
    setError(null);
    setStep('review');
  }

  async function handleConfirm() {
    if (!registrationsOpen) {
      setError(REGISTRATION_CLOSED_MESSAGE);
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      await postJson('/registrations/empresa', {
        email: data.email,
        emailConfirm: data.emailConfirm,
        nombre: data.nombre,
        apellidoPaterno: data.apellidoPaterno,
        empresa: data.empresa,
        telefono: data.telefono,
        ciudad: data.ciudad,
        estado: data.estado,
        posicionEmpresa: data.posicionEmpresa,
        posicionOtro:
          data.posicionEmpresa === 'Otro' ? data.posicionOtro : undefined,
        areaResponsabilidad: data.areaResponsabilidad,
        productosInteres: data.productosInteres,
      });
      setStep('confirm');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al enviar el registro',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brandRow}>
          <PartnerHeader />
          <Link href="/" className={styles.homeLink}>
            Inicio
          </Link>
        </div>
        <div>
          <p className={styles.kicker}>Registro empresa</p>
          <h1 className={styles.title}>Tus datos de visitante</h1>
          <p className={styles.subtitle}>
            Solo te pedimos lo necesario. Al terminar te llega el boleto por
            correo.
          </p>
        </div>
      </header>

      {!registrationsOpen ? (
        <p className={styles.closedBanner} role="status">
          {REGISTRATION_CLOSED_MESSAGE}
        </p>
      ) : null}

      <WizardShell steps={STEPS} currentStepId={step}>
        {step === 'form' ? (
          registrationsOpen ? (
            <EmpresaForm initial={data} onSubmit={handleFormSubmit} />
          ) : (
            <div className={styles.closedActions}>
              <p className="notice">
                Puedes seguir explorando el sitio. Los envíos de registro nuevo
                están deshabilitados.
              </p>
              <Link href="/" className="btn btn-empresa">
                Volver al inicio
              </Link>
            </div>
          )
        ) : null}

        {step === 'review' ? (
          <EmpresaReview
            data={data}
            submitting={submitting || !registrationsOpen}
            error={error}
            onBack={() => setStep('form')}
            onConfirm={handleConfirm}
          />
        ) : null}

        {step === 'confirm' ? <EmpresaConfirm data={data} /> : null}
      </WizardShell>

      <SiteFooter />
    </main>
  );
}
