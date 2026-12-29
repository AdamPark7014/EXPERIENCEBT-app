'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, EmptyState, PageHeader, Skeleton, StatusDot } from '@boletera/ui';
import { useAccessDevices } from '@/lib/queries';
import {
  getPrintAgentPrinter,
  getPrintAgentUrl,
  listPrintAgentPrinters,
  printTestLabel,
  probePrintAgent,
  setPrintAgentPrinter,
  setPrintAgentUrl,
} from '@/lib/print-agent';
import { RequireAccessOps } from '@/components/shell/RequireAccessOps';
import { formatRelative } from '../../scanner/format';
import { errorMessage } from '../../dashboard/format';
import page from '@/components/gallery/page.module.scss';
import styles from './devices.module.scss';

const DAY_MS = 24 * 60 * 60 * 1000;

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

/** El estado llega como código interno; en pantalla va en español. */
function deviceState(status: string, lastUseAt: string): { tone: Tone; label: string } {
  const s = status.toUpperCase();
  // La caja solo avisa al abrir turno y al cobrar: tras un día sin hacerlo, «Lista» en verde sería mentira.
  const idle = Date.now() - new Date(lastUseAt).getTime() > DAY_MS;
  if (idle && s !== 'DISABLED') return { tone: 'neutral', label: 'Sin uso reciente' };
  if (s === 'READY' || s === 'ONLINE' || s === 'ACTIVE') return { tone: 'success', label: 'Lista' };
  if (s === 'BUSY') return { tone: 'success', label: 'En uso' };
  if (s.includes('SYNC')) return { tone: 'warning', label: 'Sincronizando' };
  if (s === 'DISABLED') return { tone: 'neutral', label: 'Apagada' };
  if (s === 'OFFLINE') return { tone: 'danger', label: 'Sin conexión' };
  return { tone: 'neutral', label: 'Sin datos' };
}

/** Cajas de taquilla y la impresora de gafetes conectada a esta computadora. */
export default function AccessDevicesPage() {
  const devices = useAccessDevices();
  const rows = devices.data?.devices ?? [];
  const [agentUrl, setAgentUrl] = useState(() => getPrintAgentUrl());
  const [printerName, setPrinterName] = useState(() => getPrintAgentPrinter());
  const [printerOptions, setPrinterOptions] = useState<string[]>([]);
  const [agentMsg, setAgentMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);

  async function refreshPrinters(base: string) {
    const list = await listPrintAgentPrinters(base);
    if (!list.ok) {
      setPrinterOptions([]);
      return list;
    }
    const options = list.printers.length ? list.printers : list.preferred;
    setPrinterOptions(options);
    const stored = getPrintAgentPrinter();
    const next =
      (stored && options.includes(stored) ? stored : null) ||
      list.selected ||
      options.find((n) => /Brother\s*QL-?800/i.test(n)) ||
      options.find((n) => /QL-?800/i.test(n)) ||
      '';
    if (next) {
      setPrinterName(next);
      setPrintAgentPrinter(next);
    }
    return list;
  }

  async function onProbeAgent() {
    setAgentBusy(true);
    setPrintAgentUrl(agentUrl);
    setPrintAgentPrinter(printerName);
    await refreshPrinters(agentUrl);
    const res = await probePrintAgent(agentUrl);
    setAgentBusy(false);
    if (res.ok && res.reachable) {
      setAgentMsg({
        ok: true,
        text: `Impresora lista${res.printerName ? `: ${res.printerName}` : ''}${
          res.label?.widthMm ? `, etiqueta de ${res.label.widthMm} × ${res.label.heightMm} mm` : ''
        }`,
      });
      return;
    }
    setAgentMsg({
      ok: false,
      text: res.ok
        ? 'El programa responde, pero no encuentra la impresora. Revisa que esté encendida y conectada por USB.'
        : 'No encontré el programa de impresión. Ábrelo en esta computadora (tools/print-bridge/start.cmd) y vuelve a buscar.',
    });
  }

  async function onTestLabel() {
    setAgentBusy(true);
    setPrintAgentUrl(agentUrl);
    setPrintAgentPrinter(printerName);
    const res = await printTestLabel(agentUrl);
    setAgentBusy(false);
    setAgentMsg(
      res.ok
        ? { ok: true, text: 'Etiqueta de prueba enviada' }
        : { ok: false, text: 'No se pudo imprimir. Busca primero la impresora.' },
    );
  }

  return (
    <RequireAccessOps>
      <div className={page.page}>
        <PageHeader
          bordered={false}
          title="Dispositivos"
          description="Las cajas de taquilla y la impresora de gafetes de esta computadora."
          actions={
            <Link href="/scanner" className={page.ghostButton}>
              Abrir escáner
            </Link>
          }
        />

        <section aria-labelledby="cajas">
          <div className={page.panelHead}>
            <h2 id="cajas">Cajas de taquilla</h2>
            {rows.length ? <p>{rows.length === 1 ? '1 caja' : `${rows.length} cajas`}</p> : null}
          </div>
          {devices.isError && !devices.data ? (
            <EmptyState
              title="No se pudieron cargar las cajas"
              description={errorMessage(devices.error, 'Reintenta en unos segundos.')}
              illustration="error"
              tone="danger"
              action={
                <Button type="button" size="sm" variant="outline" onClick={() => void devices.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : devices.isPending && rows.length === 0 ? (
            <div className={styles.skeletons} role="status" aria-label="Cargando cajas">
              <Skeleton height={56} />
              <Skeleton height={56} />
              <Skeleton height={56} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              title="Todavía no hay cajas"
              description="Cada caja aparece aquí la primera vez que abre turno en la taquilla."
              illustration="inbox"
            />
          ) : (
            <ul className={styles.list}>
              {rows.map((device) => {
                const state = deviceState(device.status, device.lastHeartbeatAt);
                return (
                  <li key={device.id} className={styles.row}>
                    <span className={styles.who}>
                      <b>{device.name}</b>
                      {device.locationName && device.locationName !== device.name ? <small>{device.locationName}</small> : null}
                    </span>
                    <StatusDot tone={state.tone} size="sm" label={device.offlineMode ? 'Vendiendo sin conexión' : state.label} />
                    <span className={styles.when}>Último uso {formatRelative(device.lastHeartbeatAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={page.panel} aria-labelledby="impresora">
          <div className={page.panelHead}>
            <h2 id="impresora">Impresora de gafetes</h2>
            <p>Solo se guarda en esta computadora</p>
          </div>
          <div className={styles.printer}>
            <label className={styles.field}>
              <span>Impresora</span>
              <select
                value={printerName}
                onChange={(e) => {
                  setPrinterName(e.target.value);
                  setPrintAgentPrinter(e.target.value);
                }}
              >
                <option value="">{printerOptions.length ? 'Elegir sola la Brother QL-800' : 'Busca primero la impresora'}</option>
                {printerOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Dirección del programa de impresión</span>
              <input
                type="url"
                value={agentUrl}
                onChange={(e) => setAgentUrl(e.target.value)}
                placeholder="http://127.0.0.1:9631"
              />
            </label>
            <div className={styles.actions}>
              <Button type="button" size="sm" disabled={agentBusy} onClick={() => void onProbeAgent()}>
                {agentBusy ? 'Buscando…' : 'Buscar impresora'}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={agentBusy} onClick={() => void onTestLabel()}>
                Imprimir prueba
              </Button>
            </div>
          </div>
          {agentMsg ? (
            <p className={styles.result} data-tone={agentMsg.ok ? 'ok' : 'warn'} role="status">
              {agentMsg.text}
            </p>
          ) : null}
        </section>
      </div>
    </RequireAccessOps>
  );
}
