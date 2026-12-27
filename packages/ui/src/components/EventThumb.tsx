'use client';

import { useState, type CSSProperties } from 'react';
import { cx } from '../lib/cx';
import styles from './EventThumb.module.scss';

const HUES = [262, 300, 350, 25, 60, 150, 190, 230];
const STOP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a']);

function initials(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w.toLowerCase()));
  return (words.length ? words : [title]).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || '·';
}

function hueOf(title: string): number {
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}

export type EventThumbProps = { title: string; src?: string | null; className?: string };

/** Cartel chico de un evento. Sin cartel, o si no carga, sus iniciales sobre un color propio del evento. */
export function EventThumb({ title, src, className }: EventThumbProps) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className={cx(styles.thumb, className)}
      style={{ '--thumb-hue': hueOf(title) } as CSSProperties}
      aria-hidden="true"
    >
      {src && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element -- carteles de cualquier origen
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} />
      ) : (
        initials(title)
      )}
    </span>
  );
}
