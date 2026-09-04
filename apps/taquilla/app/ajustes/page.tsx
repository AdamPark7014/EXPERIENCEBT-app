'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getOrgId, getTaquillaToken, apiFetch } from '@/lib/auth';
import { PosShell } from '@/components/PosShell';
import {
  connectSerialPrinter,
  getBridgeUrl,
  getSerialPort,
  isSerialSupported,
  printJobSafe,
  probeBridge,
  setBridgeUrl,
} from '@/lib/thermal';
import { buildTicketsJob } from '@/lib/ticket-print';
import { buildPreviewSrcDoc, printTicketFacesChrome } from '@/lib/ticket-face-print';
import { resolveSurfaceBrand } from '@boletera/shared';
import type { PosReceipt } from '@/lib/pos/types';
import styles from './ajustes.module.scss';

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
    hoursLabel: brand.id === 'terror' ? '19:00 — 19:45' : '11:00 am — Medianoche',
    venueLabel:
      brand.id === 'terror'
        ? 'Casa del Terror Puebla'
        : 'Downtown Lomas de Angelopolis · Puebla',
    buyerName: brand.id === 'terror' ? 'Ada López' : 'Cliente de prueba',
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
  const [bridge, setBridge] = useState('');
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
    setBridge(getBridgeUrl() || 'http://127.0.0.1:9631');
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

  async function connectPrinter() {
    const ok = await connectSerialPrinter();
    setSerialOk(ok);
    setMsg(ok ? 'Impresora conectada' : 'No se pudo conectar (Chrome + USB)');
  }

  async function saveAndProbeBridge() {
    setBridgeUrl(bridge);
    setBridgeState('Probando…');
    const res = await probeBridge();
    if (res.ok && res.reachable) {
      setBridgeState('Puente e impresora en línea ✓');
    } else if (res.ok) {
      setBridgeState(
        'Puente responde, pero NO ve la impresora (revisa PRINTER_HOST y que esté encendida)',
      );
    } else {
      setBridgeState(
        `Sin conexión con el puente: ${res.error ?? 'verifica que esté corriendo en esta PC'}`,
      );
    }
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
      setMsg(e instanceof Error ? e.message : 'No se pudo imprimir la prueba');
    }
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
          <p>Generando vista previa…</p>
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
        <h2>Impresora térmica</h2>
        <p>
          Rollo Epson 80 mm (ESC/POS). Dos formas: <strong>puente de red</strong> (recomendada) o{' '}
          <strong>USB serial</strong>. Al imprimir se intenta USB, luego el puente, y al final
          ventana de texto de respaldo.
        </p>

        <h3>Puente de red (Epson Ethernet)</h3>
        <input
          type="url"
          placeholder="http://127.0.0.1:9631"
          value={bridge}
          onChange={(e) => setBridge(e.target.value)}
          aria-label="URL del puente de impresión"
        />
        <button type="button" onClick={() => void saveAndProbeBridge()}>
          Guardar y probar puente
        </button>
        {bridgeState && <p>{bridgeState}</p>}

        <h3>USB serial</h3>
        <p>Web Serial {isSerialSupported() ? 'disponible' : 'no disponible en este navegador'}.</p>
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
        <input
          type="password"
          placeholder="PIN actual"
          value={currentPin}
          onChange={(e) => setCurrentPin(e.target.value)}
        />
        <input
          type="password"
          placeholder="Nuevo PIN"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
        <button type="button" onClick={() => void savePin()}>
          Guardar PIN
        </button>
      </section>
    </PosShell>
  );
}
