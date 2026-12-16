'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getOrgId, getTaquillaToken, apiFetch } from '@/lib/auth';
import { PosShell } from '@/components/PosShell';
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
import { resolveSurfaceBrand } from '@boletera/shared';
import type { PosReceipt } from '@/lib/pos/types';
import styles from './ajustes.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

function buildTestReceipt(): PosReceipt {
  const brand = resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
  const start = new Date('2026-10-10T19:00:00-06:00').toISOString();
  const end = new Date('2026-10-10T19:45:00-06:00').toISOString();
  return {
    receiptNumber: 'RCP-PRUEBA',
    publicId: 'ORD-PRUEBA',
    localizador: 'ORD-PRUEBA',
    timestamp: new Date().toISOString(),
    terminalId: 'test',
    eventName: brand.name,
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
  const [msg, setMsg] = useState('');
  const [previewSrc, setPreviewSrc] = useState('');
  const brand = useMemo(
    () => resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null),
    [],
  );

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
    setSerialOk(Boolean(getSerialPort()));
    setBridge(getBridgeUrl());
    setBridgePrinter(getBridgePrinterName());
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    void buildPreviewSrcDoc(buildTestReceipt()).then((html) => {
      if (!cancelled) setPreviewSrc(html);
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
        `Puente en línea ✓${res.printerName ? ` · ${res.printerName}${src}` : ''}${label}`,
      );
    } else if (res.ok) {
      setBridgeState(
        'Puente responde, pero NO ve la impresora (conecta USB QL-800 / instala driver Brother)',
      );
    } else {
      setBridgeState(
        `Sin conexión con el puente: ${res.error ?? 'corre tools/print-bridge/start.cmd en esta PC'}`,
      );
    }
  }

  async function testPrintLabel() {
    setBridgeUrl(bridge);
    setBridgePrinterName(bridgePrinter);
    setMsg('Enviando etiqueta de prueba al agente local…');
    const result = await printTestLabelViaBridge({
      title: 'EXPERIENCEBT · PRUEBA',
      body: `Taquilla · ${new Date().toLocaleString('es-MX')}\nMarca: ${brand.printHeader}`,
      footer: 'Imprimir prueba · QL',
      printerName: bridgePrinter || undefined,
    });
    setMsg(
      result.ok
        ? 'Etiqueta de prueba enviada a la impresora local ✓'
        : (result.error ?? 'No se pudo imprimir la etiqueta'),
    );
  }

  async function testPrint5x8() {
    setMsg('Abriendo diálogo Chrome 5×8…');
    const result = await printTicketFacesChrome(buildTestReceipt(), { reprint: true });
    setMsg(
      result.ok
        ? 'Diálogo de impresión abierto — elige papel 5×8 in (o Guardar como PDF)'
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
    setMsg(res.ok ? 'PIN actualizado' : await res.text());
  }

  return (
    <PosShell title="Ajustes" eyebrow="Terminal" backHref="/">
      {msg && <p className={styles.msg}>{msg}</p>}

      <section className={styles.section}>
        <h2>Apariencia</h2>
        <p className={styles.smoke}>Claro para lugares con mucha luz, oscuro para la noche. Se recuerda en esta terminal.</p>
        <ThemeSwitch />
      </section>

      <section className={styles.section}>
        <h2>Boleto profesional 5×8</h2>
        <p>
          Face de cartón / PDF: <strong>5 in de ancho × 8 in de alto</strong> (retrato). Marca{' '}
          <strong>{brand.printHeader}</strong> en negro/plata — no chrome naranja. QR + nombre
          legibles en una sola cara.
        </p>
        {previewSrc ? (
          <iframe
            className={styles.preview}
            title="Vista previa boleto 5×8"
            srcDoc={previewSrc}
          />
        ) : (
          // Mismo alto que la vista previa: el botón de abajo no brinca cuando llega (CLS).
          <div className={styles.preview} role="status" aria-label="Generando vista previa" />
        )}
        <button type="button" onClick={() => void testPrint5x8()}>
          Imprimir / PDF 5×8 (Chrome)
        </button>
        <p className={styles.smoke}>
          Smoke Chrome: Destino = impresora o «Guardar como PDF» → tamaño personalizado 5×8 in
          (márgenes ninguno). Si no hay 5×8, Letter + escala 100% y recortar.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Etiqueta QL (Brother QL-800)</h2>
        <p>
          Impresora USB vía <strong>agente local</strong> en esta laptop (
          <code>tools/print-bridge</code>). No pasa por Hetzner. En cada PC: driver Brother → USB →{' '}
          <code>start.cmd</code>.
        </p>
        <input
          type="url"
          placeholder="http://127.0.0.1:9631"
          value={bridge}
          onChange={(e) => setBridge(e.target.value)}
          aria-label="URL del agente de impresión local"
        />
        <label htmlFor="ql-printer-select">Impresora Windows</label>
        <select
          id="ql-printer-select"
          value={bridgePrinter}
          onChange={(e) => {
            setBridgePrinter(e.target.value);
            setBridgePrinterName(e.target.value);
          }}
          aria-label="Impresora Windows del spooler"
        >
          <option value="">
            {printerOptions.length ? 'Auto-detectar QL-800' : 'Probar agente para listar…'}
          </option>
          {printerOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => void saveAndProbeBridge()}>
          Guardar y probar agente
        </button>
        <button type="button" onClick={() => void testPrintLabel()}>
          Imprimir prueba
        </button>
        {bridgeState && <p>{bridgeState}</p>}
        <p className={styles.smoke}>
          Arranque: doble clic <code>tools/print-bridge/start.cmd</code> (o{' '}
          <code>pnpm print-bridge</code>). Ver <code>docs/IMPRESORA-QL800.md</code>.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Impresora térmica</h2>
        <p>
          Rollo Epson 80 mm (ESC/POS). Dos formas: <strong>puente de red</strong> (recomendada) o{' '}
          <strong>USB serial</strong>. En venta/reimpresión: USB → puente → gafete 5×8 Chrome → texto
          plano.
        </p>

        <h3>Puente de red (Epson Ethernet)</h3>
        <p>
          Misma URL del agente. Con <code>PRINTER_HOST</code> el puente reenvía ESC/POS a puerto
          9100. Sin host, usa solo etiquetas Windows.
        </p>
        <button type="button" onClick={() => void saveAndProbeBridge()}>
          Guardar y probar puente
        </button>
        {bridgeState && <p>{bridgeState}</p>}

        <h3>USB serial</h3>
        <p>Web Serial {serialSupported ? 'disponible' : 'no disponible en este navegador'}.</p>
        <p>Estado: {serialOk ? 'conectada' : 'sin puerto'}</p>
        <button type="button" onClick={() => void connectPrinter()}>
          Conectar impresora USB
        </button>

        <h3>Prueba térmica</h3>
        <p>Imprime un boleto de prueba con QR y acentos (rollo 80 mm). No toca ninguna venta.</p>
        <button type="button" onClick={() => void testPrint()}>
          Imprimir boleto térmico de prueba
        </button>
      </section>

      <section className={styles.section}>
        <h2>PIN de gerente</h2>
        <p>Requerido para anulaciones, cortesías y diferencias mayores a $50.</p>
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
      </section>
    </PosShell>
  );
}
