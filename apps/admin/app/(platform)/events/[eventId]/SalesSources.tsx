'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { Button, Input, Modal } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import page from '@/components/gallery/page.module.scss';
import { count, money } from '@/lib/event-art';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import styles from './overview.module.scss';

type Sources = {
  link: string;
  sources: { source: string | null; orders: number; tickets: number; gross: number }[];
};

const PLACES = ['Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'Volante'];
const NAMES: Record<string, string> = { whatsapp: 'WhatsApp', tiktok: 'TikTok', youtube: 'YouTube' };

/** Igual que la API (`cleanSource`): «Volante Zócalo» y «volante-zocalo» son el mismo lugar. */
function tagOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
}

function placeName(tag: string): string {
  const text = tag.replace(/-/g, ' ');
  return NAMES[tag] ?? text.charAt(0).toUpperCase() + text.slice(1);
}

/** Cuánto vendió cada enlace compartido: el promotor sabe si le sirvió Instagram, el volante o el grupo de WhatsApp. */
export function SalesSources({ eventId, free }: { eventId: string; free: boolean }) {
  const [creating, setCreating] = useState(false);
  const query = useQuery({
    queryKey: queryKeys.events.sources(eventId),
    queryFn: ({ signal }) => http<Sources>(`/admin/events/${encodeURIComponent(eventId)}/sources`, { signal }),
    refetchInterval: 5 * 60_000,
  });
  const data = query.data;
  // Es un extra del resumen: si no se pudo leer, no tapa lo demás con un error.
  if (!data) return null;

  const named = data.sources.filter((s) => s.source);
  const direct = data.sources.find((s) => !s.source);
  const rows = direct && named.length ? [...named, direct] : named;
  const most = Math.max(1, ...rows.map((s) => s.tickets));

  return (
    <section className={page.panel} aria-labelledby="origenes">
      <div className={page.panelHead}>
        <h2 id="origenes">De dónde llegan las compras en línea</h2>
        <Button type="button" variant="secondary" size="sm" onClick={() => setCreating(true)}>
          Crear enlace
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className={styles.muted}>
          Crea un enlace para cada lugar donde anuncias y aquí verás cuántos boletos vendió cada uno.
        </p>
      ) : (
        <ul className={styles.channelList}>
          {rows.map((s) => (
            <li key={s.source ?? 'directo'}>
              <div className={styles.zoneHead}>
                <b>{s.source ? placeName(s.source) : 'Sin enlace'}</b>
                <span>{free ? `${count(s.tickets)} boletos` : money(s.gross)}</span>
              </div>
              <div className={styles.bar}>
                <span style={{ width: `${Math.round((s.tickets / most) * 100)}%` }} />
              </div>
              <div className={styles.zoneFoot}>
                <span>
                  {count(s.tickets)} {s.tickets === 1 ? 'boleto' : 'boletos'} en {count(s.orders)}{' '}
                  {s.orders === 1 ? 'compra' : 'compras'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {creating ? <LinkModal base={data.link} onClose={() => setCreating(false)} /> : null}
    </section>
  );
}

function LinkModal({ base, onClose }: { base: string; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const tag = tagOf(name);
  const link = tag ? `${base}?de=${tag}` : '';

  useEffect(() => {
    if (!link) return setQr(null);
    let alive = true;
    QRCode.toDataURL(link, { width: 1200, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [link]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Enlace copiado. Saldrá en el resumen con su primera compra.');
    } catch {
      toast.error('No se pudo copiar. Mantén el dedo sobre el enlace para copiarlo.');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Enlace para compartir"
      description="Quien compre después de abrirlo cuenta para este lugar durante 7 días."
      footer={
        <div className={styles.linkActions}>
          {qr ? (
            <a className={page.ghostButton} href={qr} download={`qr-${tag}.png`}>
              Descargar QR
            </a>
          ) : null}
          <Button type="button" variant="primary" disabled={!link} onClick={() => void copy()}>
            Copiar enlace
          </Button>
        </div>
      }
    >
      <div className={styles.linkForm}>
        <Input
          label="¿Dónde lo vas a compartir?"
          placeholder="Instagram, volante del centro, radio"
          autoComplete="off"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className={styles.linkPlaces}>
          {PLACES.map((place) => (
            <Button
              key={place}
              type="button"
              size="sm"
              variant="secondary"
              aria-pressed={tagOf(place) === tag}
              onClick={() => setName(place)}
            >
              {place}
            </Button>
          ))}
        </div>
        {link ? (
          <div className={styles.linkPreview}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt={`Código QR del enlace de ${name.trim()}`} width={132} height={132} /> : null}
            <p>{link}</p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
