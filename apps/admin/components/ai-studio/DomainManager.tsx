'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, EmptyState, Input } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useDomainActions,
  useDomainInfo,
  useRegistrar,
  type DomainMode,
  type DomainSurface,
} from '@/lib/queries/ai-studio';
import styles from './ai-studio.module.scss';

const SURFACES: Array<{ id: DomainSurface; label: string }> = [
  { id: 'storefront', label: 'Venta en línea' },
  { id: 'boxoffice', label: 'Taquilla' },
  { id: 'manager', label: 'Panel del organizador' },
  { id: 'admin', label: 'Admin del evento' },
  { id: 'access', label: 'Control de acceso' },
];

const STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  active: { label: 'Activo', tone: 'success' },
  pending_dns: { label: 'Esperando DNS', tone: 'warning' },
  error: { label: 'Error', tone: 'danger' },
  removed: { label: 'Dado de baja', tone: 'neutral' },
};

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })
    : '—';

/** Alta, vigencia y baja de los subdominios de un cliente, sin entrar a ningún panel de DNS. */
export function DomainManager({ orgId }: { orgId: string }) {
  const toast = useToast();
  const info = useDomainInfo(orgId);
  const actions = useDomainActions(orgId);
  const [surfaces, setSurfaces] = useState<DomainSurface[]>(SURFACES.map((s) => s.id));
  const [mode, setMode] = useState<DomainMode>('event_end');
  const [graceDays, setGraceDays] = useState(3);
  const [until, setUntil] = useState('');

  useEffect(() => {
    const st = info.data?.state;
    if (!st) return;
    setSurfaces(st.surfaces);
    setMode(st.mode);
    setGraceDays(st.graceDays);
    setUntil(st.until ? st.until.slice(0, 10) : '');
  }, [info.data?.state]);

  if (info.isPending) return <QueryLoading label="Consultando DNS…" />;
  if (info.error) return <QueryError error={info.error} onRetry={() => void info.refetch()} />;
  const data = info.data!;
  const st = data.state;
  const live = st && st.status !== 'removed';

  const body = {
    mode,
    graceDays,
    ...(mode === 'date' && until ? { until: new Date(`${until}T23:59:00-06:00`).toISOString() } : {}),
  };

  async function wrap(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.actions}>
        {st ? (
          <Badge tone={STATUS[st.status]?.tone ?? 'neutral'} variant="soft" dot>
            {STATUS[st.status]?.label ?? st.status}
          </Badge>
        ) : (
          <Badge tone="neutral" variant="soft">
            Sin dominios automáticos
          </Badge>
        )}
        {data.expiresAt ? <Badge tone="info" variant="soft">Baja automática: {fmt(data.expiresAt)}</Badge> : null}
        {st && st.mode === 'indefinite' ? <Badge tone="info" variant="soft">Indefinido</Badge> : null}
      </div>

      <div>
        {data.hosts.map((h) => (
          <div key={h.host} className={styles.hostRow}>
            <code>{h.host}</code>
            <Badge tone={h.pointsHere ? 'success' : h.ips.length ? 'warning' : 'neutral'} variant="soft" size="sm">
              {h.pointsHere ? 'Apunta al servidor' : h.ips.length ? `Apunta a ${h.ips[0]}` : 'Sin DNS'}
            </Badge>
          </div>
        ))}
      </div>
      {data.customDomainHelp ? <p className={styles.hint}>{data.customDomainHelp}</p> : null}
      {st?.lastError ? <p className={styles.warn}>{st.lastError}</p> : null}

      <span className={styles.label}>Superficies</span>
      <div className={styles.checks}>
        {SURFACES.map((s) => (
          <label key={s.id}>
            <input
              type="checkbox"
              checked={surfaces.includes(s.id)}
              onChange={(e) =>
                setSurfaces((cur) => (e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id)))
              }
            />
            {s.label}
          </label>
        ))}
      </div>

      <div className={styles.grid2}>
        <label className={styles.label}>
          Vigencia
          <select className={styles.select} value={mode} onChange={(e) => setMode(e.target.value as DomainMode)}>
            <option value="event_end">Hasta que termine el evento</option>
            <option value="date">Hasta una fecha</option>
            <option value="indefinite">Indefinido</option>
          </select>
        </label>
        {mode === 'event_end' ? (
          <Input
            label="Días de gracia"
            type="number"
            min={0}
            max={365}
            value={graceDays}
            onChange={(e) => setGraceDays(Number(e.target.value) || 0)}
          />
        ) : null}
        {mode === 'date' ? (
          <Input label="Dar de baja el" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        ) : null}
      </div>

      <div className={styles.actions}>
        <Button
          type="button"
          loading={actions.provision.isPending}
          disabled={!surfaces.length || (mode === 'date' && !until)}
          onClick={() =>
            void wrap(
              actions.provision.mutateAsync({ ...body, surfaces }),
              'Registros creados. Las rutas y certificados se activan solos al propagar el DNS.',
            )
          }
        >
          {live ? 'Volver a aplicar' : 'Dar de alta dominios'}
        </Button>
        {live ? (
          <Button
            type="button"
            variant="outline"
            loading={actions.lifecycle.isPending}
            disabled={mode === 'date' && !until}
            onClick={() => void wrap(actions.lifecycle.mutateAsync(body), 'Vigencia actualizada')}
          >
            Guardar vigencia
          </Button>
        ) : null}
        {live ? (
          <Button
            type="button"
            variant="danger"
            loading={actions.remove.isPending}
            onClick={() => {
              if (window.confirm('¿Quitar ahora los subdominios de este cliente? Su sitio deja de abrir.')) {
                void wrap(actions.remove.mutateAsync(), 'Dominios dados de baja');
              }
            }}
          >
            Dar de baja ya
          </Button>
        ) : null}
      </div>
      <p className={styles.hint}>
        Se crean los registros en el DNS (GoDaddy) y la ruta en Traefik se escribe sólo cuando el DNS ya resuelve, para no
        quemar intentos de certificado. Revisión automática cada pocos minutos.
      </p>
    </div>
  );
}

/** Buscar y comprar dominios propios (cobra a la tarjeta de la cuenta de Cloudflare). */
export function DomainPurchase() {
  const toast = useToast();
  const registrar = useRegistrar();
  const [domain, setDomain] = useState('');
  const quote = registrar.check.data;

  return (
    <div className={styles.panel}>
      <span className={styles.label}>Comprar dominio</span>
      <Input
        label="Dominio"
        placeholder="feriadepuebla2027.com"
        value={domain}
        onChange={(e) => setDomain(e.target.value)}
      />
      <div className={styles.actions}>
        <Button
          type="button"
          variant="outline"
          loading={registrar.check.isPending}
          disabled={!domain.trim()}
          onClick={() =>
            void registrar.check.mutateAsync(domain.trim()).catch((e: Error) => toast.error(e.message))
          }
        >
          Ver disponibilidad
        </Button>
      </div>
      {quote ? (
        quote.registrable && quote.pricing ? (
          <>
            <p className={styles.hint}>
              {quote.name} está disponible: {quote.pricing.registration_cost} {quote.pricing.currency} el primer año,
              renovación {quote.pricing.renewal_cost} {quote.pricing.currency}. La compra no se puede deshacer.
            </p>
            <Button
              type="button"
              variant="danger"
              loading={registrar.register.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Comprar ${quote.name} por ${quote.pricing!.registration_cost} ${quote.pricing!.currency}? Se cobra a la cuenta de Cloudflare y no es reembolsable.`,
                  )
                ) {
                  void registrar.register
                    .mutateAsync({ domain: quote.name, confirmPrice: quote.pricing!.registration_cost })
                    .then((r) => toast.success(`Compra ${r.accepted === 'completed' ? 'completada' : 'en proceso'}: ${r.domain}`))
                    .catch((e: Error) => toast.error(e.message));
                }
              }}
            >
              Comprar {quote.name}
            </Button>
          </>
        ) : (
          <EmptyState title="No disponible" description={quote.reason ?? 'Ese dominio no se puede registrar.'} size="sm" />
        )
      ) : null}
    </div>
  );
}
