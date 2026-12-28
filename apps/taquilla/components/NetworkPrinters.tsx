'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiErrorMessage } from '@/lib/api-error';
import { apiFetch, getOrgId } from '@/lib/auth';
import styles from './NetworkPrinters.module.scss';

type Printer = { id: string; name: string; host: string; port: number; profileId: string };
type Profile = { id: string; name: string };

/**
 * Impresoras térmicas de red que usa la app del teléfono cuando falla la computadora (Adam, 28-12-2026).
 * El navegador no puede hablarles directo: aquí se dan de alta y la app imprime con ellas.
 */
export function NetworkPrinters() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [printers, setPrinters] = useState<Printer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [profileId, setProfileId] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const org = getOrgId();
      const qs = org ? `?organizationId=${encodeURIComponent(org)}` : '';
      const [kinds, list] = await Promise.all([
        apiFetch('/taquilla/printing/profiles'),
        apiFetch(`/taquilla/printing/printers${qs}`),
      ]);
      if (!kinds.ok || !list.ok) throw new Error('sin respuesta');
      const found = (await kinds.json()) as Profile[];
      setProfiles(found);
      setProfileId((current) => current || found[0]?.id || '');
      setPrinters((await list.json()) as Printer[]);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void load(), [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      // «192.168.1.50:9100» también vale: el puerto casi siempre es el mismo y no se pregunta aparte.
      const [address = '', port] = host.trim().split(':');
      const res = await apiFetch('/taquilla/printing/printers', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          host: address,
          ...(port ? { port: Number(port) } : {}),
          profileId,
          organizationId: getOrgId() || undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      setName('');
      setHost('');
      setMessage('Impresora guardada. Ya aparece en la app del teléfono.');
      await load();
    } catch (error) {
      setMessage(apiErrorMessage(error, 'No se pudo guardar la impresora.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(printer: Printer) {
    // El primer toque pregunta; el segundo quita.
    if (removing !== printer.id) return setRemoving(printer.id);
    setBusy(true);
    try {
      const org = getOrgId();
      const qs = org ? `?organizationId=${encodeURIComponent(org)}` : '';
      const res = await apiFetch(`/taquilla/printing/printers/${printer.id}${qs}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await res.text());
      setMessage(`Se quitó ${printer.name}.`);
      await load();
    } catch (error) {
      setMessage(apiErrorMessage(error, 'No se pudo quitar la impresora.'));
    } finally {
      setRemoving(null);
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <p>
        Si falla la computadora, el teléfono imprime los boletos en una térmica conectada a la misma red Wi-Fi. Dala de
        alta aquí una vez y la verán todos los teléfonos de tu taquilla.
      </p>

      {failed ? (
        <p role="alert">
          No se pudieron cargar las impresoras.{' '}
          <button type="button" className={styles.plain} onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      ) : printers === null ? (
        <p role="status">Cargando impresoras…</p>
      ) : printers.length > 0 ? (
        <ul className={styles.list}>
          {printers.map((printer) => (
            <li key={printer.id}>
              <span>
                <strong>{printer.name}</strong>
                <small>
                  {printer.host}
                  {printer.port === 9100 ? '' : `:${printer.port}`} ·{' '}
                  {profiles.find((profile) => profile.id === printer.profileId)?.name ?? 'Térmica'}
                </small>
              </span>
              <button
                type="button"
                className={styles.plain}
                disabled={busy}
                aria-label={removing === printer.id ? `Confirmar: quitar ${printer.name}` : `Quitar ${printer.name}`}
                onClick={() => void remove(printer)}
                onBlur={() => setRemoving(null)}
              >
                {removing === printer.id ? 'Sí, quitar' : 'Quitar'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <form onSubmit={(event) => void save(event)}>
        <label className="ebt-field">
          <span>Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Taquilla norte" maxLength={80} required />
        </label>
        <label className="ebt-field">
          <span>Dirección en la red</span>
          <input
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="192.168.1.50"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={120}
            required
          />
        </label>
        <label className="ebt-field">
          <span>Tipo</span>
          <select value={profileId} onChange={(e) => setProfileId(e.target.value)} disabled={!profiles.length}>
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy || !profileId}>
          Guardar impresora
        </button>
      </form>
      {message ? <p role="status">{message}</p> : null}
      <p className={styles.hint}>
        La dirección sale en la hoja de configuración de la impresora: apágala y enciéndela con el botón de papel
        presionado. La prueba de impresión se hace desde la app del teléfono.
      </p>
    </div>
  );
}
