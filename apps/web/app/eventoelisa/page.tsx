'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { postJson } from '@/lib/api';
import { upperName } from '@/lib/format';
import {
  REGISTRATION_CLOSED_MESSAGE,
  allowNewRegistrations,
} from '@/lib/registrationsOpen';
import styles from './eventoelisa.module.scss';

type Step = 'form' | 'success';

type ElisaFormState = {
  nombre: string;
  telefono: string;
  codigoPostal: string;
  correo: string;
  boletos: '1' | '2';
};

type ApiOk = {
  ok?: boolean;
  message?: string;
  uuid?: string;
};

const INITIAL: ElisaFormState = {
  nombre: '',
  telefono: '',
  codigoPostal: '',
  correo: '',
  boletos: '1',
};

export default function EventoElisaPage() {
  const registrationsOpen = allowNewRegistrations();
  const [step, setStep] = useState<Step>('form');
  const [form, setForm] = useState<ElisaFormState>(INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ElisaFormState>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!registrationsOpen) {
      setError(REGISTRATION_CLOSED_MESSAGE);
      return;
    }

    const nombre = upperName(form.nombre);
    const telefono = form.telefono.replace(/\D/g, '');
    const codigoPostal = form.codigoPostal.replace(/\D/g, '');
    const correo = form.correo.trim().toLowerCase();

    if (nombre.length < 3) {
      setError('Introduce un nombre válido (mínimo 3 letras).');
      return;
    }
    if (!/^\d{10}$/.test(telefono)) {
      setError('Introduce un teléfono a 10 dígitos.');
      return;
    }
    if (!/^\d{5}$/.test(codigoPostal)) {
      setError('Introduce un código postal de 5 dígitos.');
      return;
    }
    if (!correo.includes('@')) {
      setError('Introduce un correo electrónico válido.');
      return;
    }

    setSubmitting(true);
    try {
      await postJson<ApiOk>('/registrations/elisa', {
        nombre,
        telefono,
        codigoPostal,
        correo,
        boletos: form.boletos === '2' ? 2 : 1,
      });
      setStep('success');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el registro. Intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.brand}>
          <BrandMark size={32} />
        </div>

        <figure className={styles.cartel}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/gala-de-estrellas.png"
            alt="Gala de Estrellas"
            loading="eager"
            decoding="async"
          />
        </figure>

        {step === 'form' ? (
          <>
            <header className={styles.header}>
              <p className={styles.eyebrow}>Evento especial</p>
              <h1 className={styles.title}>Registro rápido</h1>
              <p className={styles.subtitle}>
                {registrationsOpen
                  ? 'Completa estos datos y te enviamos el boleto por correo.'
                  : 'El registro de nuevos boletos está cerrado temporalmente.'}
              </p>
            </header>

            {!registrationsOpen ? (
              <p className={styles.closedBanner} role="status">
                {REGISTRATION_CLOSED_MESSAGE}
              </p>
            ) : null}

            {registrationsOpen ? (
              <form
                className={styles.form}
                onSubmit={onSubmit}
                noValidate
                aria-busy={submitting || undefined}
              >
                {error ? (
                  <p
                    id="elisa-form-error"
                    className={styles.errorBanner}
                    role="alert"
                  >
                    {error}
                  </p>
                ) : null}

                <div className={`field ${styles.fieldNombre}`}>
                  <label htmlFor="elisa-nombre">Nombre completo *</label>
                  <input
                    id="elisa-nombre"
                    name="nombre"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej. Juan Pérez"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'elisa-form-error' : undefined}
                    minLength={3}
                    value={form.nombre}
                    onChange={(e) =>
                      update('nombre', e.target.value.toUpperCase())
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="elisa-correo">Correo electrónico *</label>
                  <input
                    id="elisa-correo"
                    name="correo"
                    type="email"
                    autoComplete="email"
                    placeholder="ejemplo@correo.com"
                    required
                    aria-required="true"
                    value={form.correo}
                    onChange={(e) => update('correo', e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="elisa-telefono">Teléfono celular *</label>
                  <input
                    id="elisa-telefono"
                    name="telefono"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="Ej. 2221234567"
                    required
                    aria-required="true"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    value={form.telefono}
                    onChange={(e) =>
                      update(
                        'telefono',
                        e.target.value.replace(/\D/g, '').slice(0, 10),
                      )
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="elisa-codigoPostal">Código postal *</label>
                  <input
                    id="elisa-codigoPostal"
                    name="codigoPostal"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="Ej. 72000"
                    required
                    aria-required="true"
                    maxLength={5}
                    pattern="[0-9]{5}"
                    value={form.codigoPostal}
                    onChange={(e) =>
                      update(
                        'codigoPostal',
                        e.target.value.replace(/\D/g, '').slice(0, 5),
                      )
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="elisa-boletos">Cantidad de boletos *</label>
                  <select
                    id="elisa-boletos"
                    name="boletos"
                    required
                    aria-required="true"
                    value={form.boletos}
                    onChange={(e) =>
                      update(
                        'boletos',
                        e.target.value === '2' ? '2' : '1',
                      )
                    }
                  >
                    <option value="1">1 Boleto</option>
                    <option value="2">2 Boletos</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className={`btn btn-primary ${styles.submit}`}
                  disabled={submitting}
                  aria-busy={submitting}
                >
                  {submitting ? 'Enviando…' : 'Enviar registro'}
                </button>

                {submitting ? (
                  <p className="sr-only" aria-live="polite">
                    Enviando registro, espera por favor.
                  </p>
                ) : null}
              </form>
            ) : (
              <Link href="/" className={styles.homeLink}>
                Volver al inicio
              </Link>
            )}
          </>
        ) : (
          <div className={styles.success}>
            <div className={styles.successIcon} aria-hidden>
              ✓
            </div>
            <h1 className={styles.successTitle}>¡Listo!</h1>
            <p className={styles.successText}>
              Revisa tu correo para confirmar tu asistencia y recibir tu boleto
              digital con código QR.
            </p>
            <Link href="/" className={styles.homeLink}>
              Volver al inicio
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
