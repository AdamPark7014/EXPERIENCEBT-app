'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { getOrgId, getTaquillaToken, getTaquillaUser, apiFetch } from '@/lib/auth';
import { PosShell } from '@/components/PosShell';
import { NetworkPrinters } from '@/components/NetworkPrinters';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import {
  connectSerialPrinter,
  getBridgePrinterName,
  getBridgeUrl,
  getSerialPort,
  isSerialSupported,
  listBridgePrinters,
  printJobSafe,
  printTestLabelViaBridge,
  probeBridge,
  setBridgePrinterName,
  setBridgeUrl,
} from '@/lib/thermal';
import { buildTicketsJob } from '@/lib/ticket-print';
import { buildPreviewSrcDoc, printTicketFacesChrome } from '@/lib/ticket-face-print';
import { marcaImpresa } from '@/lib/surface-brand';
import type { PosReceipt } from '@/lib/pos/types';
import styles from './ajustes.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

function buildTestReceipt(): PosReceipt {
  const start = new Date('2026-10-10T19:00:00-06:00').toISOString();
  const end = new Date('2026-10-10T19:45:00-06:00').toISOString();
  return {
    receiptNumber: 'RCP-PRUEBA',
    publicId: 'ORD-PRUEBA',
    localizador: 'ORD-PRUEBA',
    timestamp: new Date().toISOString(),
    terminalId: 'test',
    eventName: 'Evento de prueba',
    eventStartsAt: start,
    eventEndsAt: end,
    hoursLabel: '11:00 am — Medianoche',
    venueLabel: 'Recinto de prueba · Puebla',
    buyerName: 'Cliente de prueba',
    quantity: 1,
    subtotal: 0,
    fees: 0,
    taxes: 0,
    total: 0,
    paymentMethod: 'CASH',
    ticketCodes: [{ barcode: 'BLT-PRUEBA00000001', seatInfo: 'Entrada General' }],
  };
}

/** Boleto de prueba térmico: layout 80 mm (sin venta real). */
function buildTestJob() {
  return buildTicketsJob(buildTestReceipt(), {
    reprint: true,
    kickDrawer: false,
    withReceipt: false,
  });
}

export default function AjustesPage() {
  const router = useRouter();
  const [serialOk, setSerialOk] = useState(false);
  // Se sabe solo en el navegador: leerlo al pintar en el servidor rompía la hidratación.
  const [serialSupported, setSerialSupported] = useState(false);
  useEffect(() => setSerialSupported(isSerialSupported()), []);
  const [bridge, setBridge] = useState('');
  const [bridgePrinter, setBridgePrinter] = useState('');
  const [printerOptions, setPrinterOptions] = useState<string[]>([]);
  const [bridgeState, setBridgeState] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  // El PIN lo pone el gerente: al cajero la API le contesta 403, así que solo se le explica.
  const [isManager, setIsManager] = useState(false);
  useEffect(() => setIsManager(['VENUE_MANAGER', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN'].includes(getTaquillaUser()?.role ?? '')), []);
  const [msg, setMsg] = useState('');
  const [previewSrc, setPreviewSrc] = useState('');
  // Depende del dominio, que solo se conoce en el navegador: se pone al montar para no pintar otra marca en el primer dibujo.
  const [marca, setMarca] = useState('');
  useEffect(() => setMarca(marcaImpresa().printHeader), []);

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
    setSerialOk(Boolean(getSerialPort()));
    setBridge(getBridgeUrl());
    setBridgePrinter(getBridgePrinterName());
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    void buildPreviewSrcDoc(buildTestReceipt()).then((html) => {
      // El boleto mide 5 in (480 px): se escala al ancho del cuadro para verse completo en cualquier pantalla.
      const fit =
        '<script>(function(){function f(){document.documentElement.style.zoom=String(Math.min(1,innerWidth/480));}f();addEventListener("resize",f);})();</script>';
      if (!cancelled) setPreviewSrc(html.includes('</body>') ? html.replace('</body>', `${fit}</body>`) : html + fit);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshPrinters(url?: string) {
    if (url) setBridgeUrl(url);
    const list = await listBridgePrinters();
    if (!list.ok) {
      setPrinterOptions([]);
      return list;
    }
    const options =
      list.printers.length > 0
        ? list.printers
        : list.preferred.length > 0
          ? list.preferred
          : [];
    setPrinterOptions(options);
    const stored = getBridgePrinterName();
    const next =
      (stored && options.includes(stored) ? stored : null) ||
      list.selected ||
      options.find((n) => /Brother\s*QL-?800/i.test(n)) ||
      options.find((n) => /QL-?800/i.test(n)) ||
      '';
    if (next) {
      setBridgePrinter(next);
      setBridgePrinterName(next);
    }
    return list;
  }

  async function connectPrinter() {
    const ok = await connectSerialPrinter();
    setSerialOk(ok);
    setMsg(ok ? 'Impresora conectada' : 'No se pudo conectar (Chrome + USB)');
  }

  async function testPrint() {
    setMsg('Imprimiendo prueba térmica…');
    const job = buildTestJob();
    try {
      const via = await printJobSafe(job.bytes, job.fallbackText);
      setMsg(
        via === 'popup'
          ? 'Salió por ventana de respaldo (sin impresora térmica conectada)'
          : `Boleto térmico de prueba impreso vía ${via === 'bridge' ? 'puente de red' : 'USB serial'} ✓`,
      );
    } catch (e) {
      setMsg(apiErrorMessage(e, 'No se pudo imprimir la prueba'));
    }
  }

  async function saveAndProbeBridge() {
    setBridgeUrl(bridge);
    setBridgePrinterName(bridgePrinter);
    setBridgeState('Probando…');
    await refreshPrinters(bridge);
    const res = await probeBridge();
    if (res.ok && res.reachable) {
      const label =
        res.label?.widthMm && res.label?.heightMm
          ? ` · etiqueta ${res.label.widthMm}×${res.label.heightMm} mm`
          : '';
      const src = res.printerSource ? ` (${res.printerSource})` : '';
      setBridgeState(
        `Conectado ✓${res.printerName ? ` · ${res.printerName}${src}` : ''}${label}`,
      );
    } else if (res.ok) {
      setBridgeState(
        'El programa de impresión responde, pero no ve la impresora de etiquetas. Revisa que esté encendida y con el cable USB puesto.',
      );
    } else {
      setBridgeState(
        'El programa de impresión no responde. Ábrelo en esta computadora y vuelve a probar.',
      );
    }
  }

  async function testPrintLabel() {
    setBridgeUrl(bridge);
    setBridgePrinterName(bridgePrinter);
    setMsg('Enviando etiqueta de prueba…');
    const result = await printTestLabelViaBridge({
      title: 'EXPERIENCEBT · PRUEBA',
      body: `Taquilla · ${new Date().toLocaleString('es-MX')}\nMarca: ${marca}`,
      footer: 'Etiqueta de prueba',
      printerName: bridgePrinter || undefined,
    });
    setMsg(
      result.ok
        ? 'Etiqueta de prueba enviada ✓'
        : (result.error ?? 'No se pudo imprimir la etiqueta'),
    );
  }

  async function testPrint5x8() {
    setMsg('Abriendo el cuadro de impresión…');
    const result = await printTicketFacesChrome(buildTestReceipt(), { reprint: true });
    setMsg(
      result.ok
        ? 'Elige papel de 5 × 8 pulgadas o «Guardar como PDF».'
        : result.error,
    );
  }

  async function savePin() {
    const orgId = getOrgId();
    if (!orgId || !pin) return;
    const res = await apiFetch('/taquilla/manager-pin', {
      method: 'POST',
      body: JSON.stringify({ organizationId: orgId, pin, currentPin: currentPin || undefined }),
    });
    setMsg(res.ok ? 'PIN actualizado' : apiErrorMessage(await res.text(), 'No se pudo guardar el PIN'));
  }

  return (
    <PosShell title="Ajustes" backHref="/" size="md">
      {msg && <p className={styles.msg}>{msg}</p>}

      <section className={styles.section}>
        <h2>Apariencia</h2>
        <div className={styles.body}>
          <p className={styles.smoke}>Claro para lugares con mucha luz, oscuro para la noche. Se recuerda en esta terminal.</p>
          <ThemeSwitch />
        </div>
      </section>

      <section className={styles.section}>
        <h2>Boleto de cartón 5 × 8</h2>
        <div className={styles.body}>
          <p>
            Boleto de 5 × 8 pulgadas con la marca <strong>{marca}</strong>, el QR y el nombre del
            comprador en una sola cara. Sirve para cartón o para guardarlo como PDF.
          </p>
          {previewSrc ? (
            <iframe className={styles.preview} title="Vista previa del boleto 5 × 8" srcDoc={previewSrc} />
          ) : (
            // Mismo alto que la vista previa: el botón de abajo no brinca cuando llega (CLS).
            <div className={styles.preview} role="status" aria-label="Generando vista previa" />
          )}
          <button type="button" onClick={() => void testPrint5x8()}>
            Imprimir boleto de prueba
          </button>
          <p className={styles.smoke}>
            En el cuadro de impresión elige la impresora o «Guardar como PDF», tamaño 5 × 8 pulgadas y márgenes en
            «Ninguno».
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Programa de impresión</h2>
        <div className={styles.body}>
          <p>
            La impresora de etiquetas y la térmica de red se usan con el programa de impresión de ExperienceBT, que
            debe estar abierto en esta computadora. Soporte te ayuda a instalarlo la primera vez.
          </p>
          <label className="ebt-field">
            <span>Dirección del programa</span>
            <input
              type="url"
              placeholder="http://127.0.0.1:9631"
              value={bridge}
              onChange={(e) => setBridge(e.target.value)}
            />
          </label>
          <label className="ebt-field">
            <span>Impresora de etiquetas</span>
            <select
              value={bridgePrinter}
              onChange={(e) => {
                setBridgePrinter(e.target.value);
                setBridgePrinterName(e.target.value);
              }}
            >
              <option value="">
                {printerOptions.length ? 'Elegir sola la Brother QL-800' : 'Prueba la conexión para ver la lista'}
              </option>
              {printerOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void saveAndProbeBridge()}>
            Guardar y probar conexión
          </button>
          <button type="button" className={styles.secondary} onClick={() => void testPrintLabel()}>
            Imprimir etiqueta de prueba
          </button>
          {bridgeState && <p role="status">{bridgeState}</p>}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Impresora térmica de 80 mm</h2>
        <div className={styles.body}>
          <p>
            Si está en red, se usa con el programa de impresión de arriba. Si está conectada por cable USB a esta
            computadora, conéctala aquí.
          </p>
          <p role="status">
            {serialSupported
              ? serialOk
                ? 'Impresora USB conectada.'
                : 'Ninguna impresora USB conectada.'
              : 'Este navegador no permite impresoras USB; usa Chrome o Edge.'}
          </p>
          <button type="button" onClick={() => void connectPrinter()} disabled={!serialSupported}>
            Conectar impresora USB
          </button>
          <button type="button" className={styles.secondary} onClick={() => void testPrint()}>
            Imprimir boleto térmico de prueba
          </button>
          <p className={styles.smoke}>La prueba lleva QR y acentos y no toca ninguna venta.</p>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Impresoras para el teléfono</h2>
        <div className={styles.body}>
          <NetworkPrinters />
        </div>
      </section>

      <section className={styles.section}>
        <h2>Tu contraseña</h2>
        <PasswordForm />
      </section>

      <section className={styles.section}>
        <h2>PIN de gerente</h2>
        <div className={styles.body}>
          <p>Requerido para anulaciones, cortesías y diferencias mayores a $50.</p>
          {isManager ? (
            <>
              <label className="ebt-field">
                <span>PIN actual</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                />
              </label>
              <label className="ebt-field">
                <span>PIN nuevo (4 a 8 dígitos)</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
              </label>
              <button type="button" onClick={() => void savePin()}>
                Guardar PIN
              </button>
            </>
          ) : (
            <p>Lo crea o lo cambia el gerente, entrando aquí con su cuenta.</p>
          )}
        </div>
      </section>
    </PosShell>
  );
}

/** El cajero cambia aquí la contraseña temporal que le dieron, sin esperar un correo. */
function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    if (next.length < 8) return setNote('La contraseña nueva debe tener al menos 8 caracteres.');
    if (next !== again) return setNote('Las dos contraseñas nuevas no son iguales.');
    setBusy(true);
    setNote('');
    try {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current, password: next }),
      });
      if (!res.ok) return setNote(apiErrorMessage(await res.text(), 'No se pudo cambiar la contraseña.'));
      setCurrent('');
      setNext('');
      setAgain('');
      setNote('Contraseña cambiada. Tu turno sigue abierto.');
    } catch (e) {
      setNote(apiErrorMessage(e, 'No se pudo cambiar la contraseña.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.body} onSubmit={(e) => void save(e)}>
      <label className="ebt-field">
        <span>Contraseña actual</span>
        <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="ebt-field">
        <span>Contraseña nueva (al menos 8 caracteres)</span>
        <input type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="ebt-field">
        <span>Repite la nueva</span>
        <input type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? 'Guardando…' : 'Cambiar contraseña'}
      </button>
      {note && <p role="status">{note}</p>}
    </form>
  );
}
