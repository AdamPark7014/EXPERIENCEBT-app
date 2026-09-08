'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatusDot,
} from '@boletera/ui';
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
import styles from '../../access-control/access-control.module.scss';

function toneForStatus(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  const s = status.toUpperCase();
  if (s === 'READY' || s === 'ONLINE' || s === 'ACTIVE') return 'success';
  if (s === 'OFFLINE' || s === 'DISABLED') return 'danger';
  if (s.includes('SYNC') || s === 'BUSY') return 'warning';
  return 'neutral';
}

/** Canonical devices page — POS terminals + scanner stations (próximamente). */
export default function AccessDevicesPage() {
  const devices = useAccessDevices();
  const rows = devices.data?.devices ?? [];
  const [agentUrl, setAgentUrl] = useState(() => getPrintAgentUrl());
  const [printerName, setPrinterName] = useState(() => getPrintAgentPrinter());
  const [printerOptions, setPrinterOptions] = useState<string[]>([]);
  const [agentMsg, setAgentMsg] = useState<string | null>(null);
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
      const src = res.printerSource ? ` (${res.printerSource})` : '';
      setAgentMsg(
        `Agente OK${res.printerName ? ` · ${res.printerName}${src}` : ''}${
          res.label?.widthMm ? ` · ${res.label.widthMm}×${res.label.heightMm} mm` : ''
        }`,
      );
      return;
    }
    if (res.ok) {
      setAgentMsg('Agente responde, pero no ve la impresora (USB QL-800 / driver Brother).');
      return;
    }
    setAgentMsg(`Sin agente: ${res.error ?? 'corre tools/print-bridge/start.cmd en esta PC'}`);
  }

  async function onTestLabel() {
    setAgentBusy(true);
    setPrintAgentUrl(agentUrl);
    setPrintAgentPrinter(printerName);
    const res = await printTestLabel(agentUrl);
    setAgentBusy(false);
    setAgentMsg(
      res.ok
        ? 'Etiqueta de prueba enviada ✓'
        : (res.error ?? 'No se pudo imprimir'),
    );
  }

  return (
    <RequireAccessOps>
      <div className={styles.page}>
        <PageHeader
          eyebrow="Control de accesos"
          title="Dispositivos y terminales"
          description="Estado de terminales de piso y estaciones de puerta."
          breadcrumbs={[
            { label: 'Inicio', href: '/dashboard' },
            { label: 'Control de accesos', href: '/access' },
            { label: 'Dispositivos' },
          ]}
        />

        <Card padding="md">
          <CardHeader
            title="Impresora de etiquetas (local)"
            description="Agente en esta laptop (localhost). Portable: driver Brother + USB + start.cmd. Ver docs/IMPRESORA-QL800.md."
            actions={
              <Badge tone="neutral" variant="soft" size="sm">
                PRINT_AGENT_URL
              </Badge>
            }
          />
          <div
            className={styles.deviceMeta}
            style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
          >
            <label className={styles.note} htmlFor="print-agent-url">
              URL del agente
            </label>
            <input
              id="print-agent-url"
              type="url"
              value={agentUrl}
              onChange={(e) => setAgentUrl(e.target.value)}
              placeholder="http://127.0.0.1:9631"
              style={{
                padding: '0.55rem 0.75rem',
                borderRadius: 8,
                border: '1px solid var(--border, #ccc)',
                fontSize: '0.875rem',
              }}
            />
            <label className={styles.note} htmlFor="print-agent-printer">
              Impresora Windows
            </label>
            <select
              id="print-agent-printer"
              value={printerName}
              onChange={(e) => {
                setPrinterName(e.target.value);
                setPrintAgentPrinter(e.target.value);
              }}
              style={{
                padding: '0.55rem 0.75rem',
                borderRadius: 8,
                border: '1px solid var(--border, #ccc)',
                fontSize: '0.875rem',
              }}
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Button type="button" size="sm" disabled={agentBusy} onClick={() => void onProbeAgent()}>
                Probar agente
              </Button>
              <Button type="button" size="sm" disabled={agentBusy} onClick={() => void onTestLabel()}>
                Imprimir prueba
              </Button>
            </div>
            {agentMsg ? <p className={styles.note}>{agentMsg}</p> : null}
          </div>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Terminales POS"
            description="Terminales de taquilla · último sync como heartbeat"
            actions={
              <Badge tone={rows.length ? 'success' : 'neutral'} variant="soft" size="sm">
                {rows.length} dispositivo(s)
              </Badge>
            }
          />

          {devices.isError ? (
            <EmptyState
              title="No se pudieron cargar dispositivos"
              description={
                devices.error instanceof Error ? devices.error.message : 'Error de API'
              }
              illustration="error"
              tone="danger"
              action={
                <Button type="button" size="sm" onClick={() => void devices.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : devices.isPending && rows.length === 0 ? (
            <EmptyState title="Cargando terminales…" illustration="inbox" size="sm" />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Sin terminales registrados"
              description="No hay terminales de taquilla en esta organización. Se registran al iniciar caja en el POS."
              illustration="inbox"
              hints={[
                'Abrir taquilla e iniciar terminal',
                'El escáner web opera como estación de puerta local',
              ]}
              action={
                <Link href="/scanner" className={styles.note}>
                  Ir al escáner →
                </Link>
              }
              secondaryAction={
                <Link href="/staff" className={styles.note}>
                  Invitar personal de acceso
                </Link>
              }
            />
          ) : (
            <ul className={styles.deviceList} aria-label="Terminales">
              {rows.map((device) => (
                <li key={device.id} className={styles.deviceRow}>
                  <div className={styles.deviceMeta}>
                    <StatusDot
                      tone={toneForStatus(device.status)}
                      pulse={device.status.toUpperCase() === 'READY'}
                      label={device.name}
                    />
                    <span>
                      {device.locationName}
                      {device.offlineMode ? ' · offline' : ''}
                    </span>
                  </div>
                  <div className={styles.deviceMeta} style={{ textAlign: 'right' }}>
                    <Badge tone={toneForStatus(device.status)} variant="soft" size="sm">
                      {device.status}
                    </Badge>
                    <span>Sync {formatRelative(device.lastHeartbeatAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padding="md">
          <CardHeader
            title="Estaciones de escáner"
            description="Registro y heartbeat de dispositivos de puerta en el servidor"
          />
          <EmptyState
            title="Próximamente"
            description="El nombre de estación se configura hoy en el escáner del navegador. El inventario centralizado de puertas llegará en una próxima versión."
            illustration="inbox"
            action={
              <Link href="/scanner" className={styles.note}>
                Abrir escáner →
              </Link>
            }
          />
        </Card>
      </div>
    </RequireAccessOps>
  );
}
