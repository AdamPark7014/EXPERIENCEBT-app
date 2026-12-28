'use client';

import { FormEvent, useState } from 'react';
import { SugerenciaCorreo } from '@/components/SugerenciaCorreo';
import { api, errorMessage } from '@/lib/api';
import styles from './WaitlistSignup.module.scss';

export function WaitlistSignup({
  eventId,
  eventTitle,
  offerId,
}: {
  eventId: string;
  eventTitle: string;
  offerId?: string;
}) {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api('/waitlist/join', {
        method: 'POST',
        body: JSON.stringify({ eventId, email, offerId, quantity: 1 }),
      });
      setDone(true);
    } catch (err) {
      setError(
        errorMessage(err, 'No pudimos registrarte. ¿Ya estás en la lista?'),
      );
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className={styles.hecha} role="status">
        <h2>Ya estás en la lista</h2>
        <p>
          Te escribimos a {email} en cuanto se libere un boleto para {eventTitle}.
        </p>
      </div>
    );
  }

  return (
    <section className={styles.lista} aria-label="Lista de espera">
      <h2>Te avisamos si se libera uno</h2>
      <p>Los boletos se agotaron. Déjanos tu correo: no tiene costo ni te compromete a comprar.</p>
      <form onSubmit={onSubmit} className={styles.formulario}>
        <label>
          Correo electrónico
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? 'Enviando…' : 'Avísame'}
        </button>
      </form>
      <SugerenciaCorreo correo={email} onCorregir={setEmail} />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
