'use client';

import { useState } from 'react';
import Link from 'next/link';
import { WizardShell } from '@/components/WizardShell';
import { PartnerHeader } from '@/components/PartnerHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { EstudianteForm } from '@/components/estudiante/EstudianteForm';
import { EstudianteReview } from '@/components/estudiante/EstudianteReview';
import { EstudianteConfirm } from '@/components/estudiante/EstudianteConfirm';
import {
  EMPTY_ESTUDIANTE_FORM,
  type EstudianteFormData,
} from '@/components/estudiante/types';
import { postJson } from '@/lib/api';
import {
  REGISTRATION_CLOSED_MESSAGE,
  allowNewRegistrations,
} from '@/lib/registrationsOpen';
import styles from './estudiantes.module.scss';

type Step = 'form' | 'review' | 'confirm';

const STEPS = [
  { id: 'form', label: 'Datos' },
  { id: 'review', label: 'Revisar' },
  { id: 'confirm', label: 'Listo' },
];

type RegistrationResponse = {
  ok?: boolean;
  uuid?: string;
  qrDataUrl?: string;
  message?: string;
};

export default function EstudiantesPage() {
  const registrationsOpen = allowNewRegistrations();
  const [step, setStep] = useState<Step>('form');
  const [data, setData] = useState<EstudianteFormData>(EMPTY_ESTUDIANTE_FORM);
  const [qrDataUrl, setQrDataUrl] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFormSubmit(next: EstudianteFormData) {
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
      const res = await postJson<RegistrationResponse>(
        '/registrations/estudiante',
        {
          email: data.email,
          nombre: data.nombre,
          apellidoPaterno: data.apellidoPaterno,
          telefono: data.telefono,
          institucionEducativa: data.institucionEducativa,
          grado: data.grado,
        },
      );
      if (res?.qrDataUrl) setQrDataUrl(res.qrDataUrl);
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
          <p className={styles.kicker}>Registro estudiante</p>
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
            <EstudianteForm initial={data} onSubmit={handleFormSubmit} />
          ) : (
            <div className={styles.closedActions}>
              <p className="notice">
                Puedes seguir explorando el sitio. Los envíos de registro nuevo
                están deshabilitados.
              </p>
              <Link href="/" className="btn btn-estudiante">
                Volver al inicio
              </Link>
            </div>
          )
        ) : null}

        {step === 'review' ? (
          <EstudianteReview
            data={data}
            submitting={submitting || !registrationsOpen}
            error={error}
            onBack={() => setStep('form')}
            onConfirm={handleConfirm}
          />
        ) : null}

        {step === 'confirm' ? (
          <EstudianteConfirm data={data} qrDataUrl={qrDataUrl} />
        ) : null}
      </WizardShell>

      <SiteFooter />
    </main>
  );
}
