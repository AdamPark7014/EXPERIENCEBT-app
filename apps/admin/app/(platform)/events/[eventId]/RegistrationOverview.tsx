'use client';

import { KpiCard } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';
import { ICON_COLORS } from '@/components/shell/icon-tones';
import { count } from '@/lib/event-art';
import type { EventReport, RankedItem, RegistrationReport } from '@/lib/queries/event-report';
import page from '@/components/gallery/page.module.scss';
import styles from './overview.module.scss';
import reg from './registration.module.scss';

const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'en', 'y', 'e', 'o', 'para', 'por', 'con', 'a']);

/**
 * Los datos de registro llegan en MAYÚSCULAS («UNIVERSIDAD AUTÓNOMA DE TLAXCALA»): se muestran con mayúscula inicial,
 * conservando siglas cortas (BUAP, UDAL, KOI). El texto original queda en el title.
 */
function readableLabel(raw: string): string {
  if (raw !== raw.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]{3}/.test(raw)) return raw;
  const words = raw.split(/\s+/);
  const acronymMax = words.length === 1 ? 5 : 4;
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      if (w.length <= acronymMax && /^[A-ZÑ]+$/.test(w) && !SMALL_WORDS.has(lower)) return w;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/** Colores por tipo de registro (los del sitio de registro: empresarios magenta, estudiantes azul). */
const TYPE_TONES = ['#e11d8a', '#2b6de8', '#0d9488', '#7c5cff', '#ea580c'];

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

function shortDay(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const s = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadRegistrationReport(r: EventReport, g: RegistrationReport) {
  const ranked = (title: string, rows: RankedItem[]) =>
    rows.length ? [[], [title, 'Registros'], ...rows.map((x) => [x.label, x.total])] : [];
  const lines: (string | number)[][] = [
    ['Evento', r.event.title],
    ['Cliente', r.organization.name],
    ['Generado', new Date(r.generatedAt).toLocaleString('es-MX')],
    [],
    ['Registrados', g.registered],
    ['Entraron', g.entered],
    ['No asistieron', Math.max(0, g.registered - g.entered)],
    ['Asistencia', `${pct(g.entered, g.registered)}%`],
    ['Altas en sitio', g.onSite],
    ['Gafetes impresos', g.printed],
    [],
    ['Tipo', 'Registrados', 'Entraron', 'Asistencia'],
    ...g.byType.map((t) => [t.name, t.registered, t.entered, `${pct(t.entered, t.registered)}%`]),
    [],
    ['Día', 'Personas', 'Entradas', 'Salidas'],
    ...r.accessByDay.map((d) => [d.date, d.people ?? 0, d.entries, d.exits]),
    ...ranked('Empresas', g.top.companies),
    ...ranked('Sectores', g.top.sectors),
    ...ranked('Productos de interés', g.top.interests),
    ...ranked('Áreas de interés', g.top.areas ?? []),
    ...ranked('Escuelas', g.top.schools),
    ...ranked('Carreras', g.top.careers),
  ];
  const csv = lines.map((row) => row.map(csvCell).join(',')).join('\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registro-${r.event.slug}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function Ranking({ id, title, hint, rows, tone }: { id: string; title: string; hint: string; rows: RankedItem[]; tone: string }) {
  if (rows.length === 0) return null;
  const max = Math.max(1, ...rows.map((x) => x.total));
  return (
    <section className={page.panel} aria-labelledby={id}>
      <div className={page.panelHead}>
        <h2 id={id}>{title}</h2>
        <p>{hint}</p>
      </div>
      <ol className={reg.ranking}>
        {rows.map((x) => (
          <li key={x.label}>
            <div className={styles.zoneHead}>
              <b title={x.label}>{readableLabel(x.label)}</b>
              <span>{count(x.total)}</span>
            </div>
            <div className={styles.bar}>
              <span style={{ width: `${Math.round((x.total / max) * 100)}%`, background: tone }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Resumen de un evento de registro (gafetes sin cobro, 13-12-2026): cuántos se registraron, cuántas
 * personas entraron de verdad, por tipo y por día, y de dónde viene la gente. Sin dinero ni «ventas».
 */
export function RegistrationOverview({ r, g }: { r: EventReport; g: RegistrationReport }) {
  const noShow = Math.max(0, g.registered - g.entered);
  const accessMax = Math.max(1, ...r.accessByDay.map((d) => Math.max(d.people ?? 0, d.entries, d.exits)));
  // Personas: color del cliente si el panel lo trae; si no, violeta para no confundirse con las entradas (verde).
  const accent = 'var(--ev-accent, #7c5cff)';

  return (
    <div className={styles.stack}>
      <div className={styles.kpis}>
        <KpiCard
          label="Registrados"
          value={count(g.registered)}
          hint={g.byType.map((t) => `${count(t.registered)} ${t.name.toLowerCase()}`).join(' · ')}
          icon={<ShellIcon name="team" size={16} />}
          iconColor={ICON_COLORS.violet}
        />
        <KpiCard
          label="Entraron"
          value={count(g.entered)}
          hint={`${pct(g.entered, g.registered)}% de asistencia`}
          icon={<ShellIcon name="scanner" size={16} />}
          iconColor={ICON_COLORS.teal}
        />
        <KpiCard
          label="No asistieron"
          value={count(noShow)}
          hint={`${pct(noShow, g.registered)}% de los registrados`}
          icon={<ShellIcon name="user" size={16} />}
          iconColor={ICON_COLORS.orange}
        />
        <KpiCard
          label="Gafetes impresos"
          value={count(g.printed)}
          hint={`${count(g.onSite)} altas en sitio`}
          icon={<ShellIcon name="reports" size={16} />}
          iconColor={ICON_COLORS.pink}
        />
      </div>

      <div className={styles.twoCol}>
        <section className={page.panel} aria-labelledby="tipos">
          <div className={page.panelHead}>
            <h2 id="tipos">Asistencia por tipo</h2>
            <p>Registrados y quién entró</p>
          </div>
          <div className={styles.ring}>
            <div
              className={styles.donut}
              style={{ ['--p' as string]: `${pct(g.entered, g.registered)}` }}
              role="img"
              aria-label={`${pct(g.entered, g.registered)}% de los registrados entró`}
            >
              <span>
                <b>{pct(g.entered, g.registered)}%</b>
                asistió
              </span>
            </div>
            <ul className={styles.zoneList}>
              {g.byType.map((t, i) => (
                <li key={t.name}>
                  <div className={styles.zoneHead}>
                    <b>{t.name}</b>
                    <span>
                      {count(t.entered)} / {count(t.registered)}
                    </span>
                  </div>
                  <div className={styles.bar}>
                    <span
                      style={{
                        width: `${pct(t.entered, t.registered)}%`,
                        background: TYPE_TONES[i % TYPE_TONES.length],
                      }}
                    />
                  </div>
                  <div className={styles.zoneFoot}>
                    <span>{pct(t.entered, t.registered)}% entró</span>
                    <span>{count(t.registered - t.entered)} no vinieron</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={page.panel} aria-labelledby="dias">
          <div className={page.panelHead}>
            <h2 id="dias">Asistencia por día</h2>
            <p>Personas distintas que entraron</p>
          </div>
          {r.accessByDay.length === 0 ? (
            <p className={styles.muted}>Aún no hay escaneos en puerta.</p>
          ) : (
            <div className={styles.accessGrid}>
              {r.accessByDay.map((d) => (
                <div key={d.date} className={styles.accessDay}>
                  <b>{shortDay(d.date)}</b>
                  <strong className={reg.dayPeople}>{count(d.people ?? 0)}</strong>
                  <div className={styles.accessBars}>
                    <span
                      style={{ height: `${Math.max(4, ((d.people ?? 0) / accessMax) * 100)}%`, background: accent }}
                    />
                    <span className={styles.entries} style={{ height: `${Math.max(4, (d.entries / accessMax) * 100)}%` }} />
                    <span className={styles.exits} style={{ height: `${Math.max(4, (d.exits / accessMax) * 100)}%` }} />
                  </div>
                  <span className={styles.accessNums}>
                    <span>
                      <i style={{ background: accent }} />
                      {count(d.people ?? 0)} personas
                    </span>
                    <span>
                      <i className={styles.entryDot} />
                      {count(d.entries)} entradas
                    </span>
                    <span>
                      <i className={styles.exitDot} />
                      {count(d.exits)} salidas
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className={styles.twoCol}>
        <Ranking id="empresas" title="Empresas" hint="Con más registros" rows={g.top.companies} tone={TYPE_TONES[0]} />
        <Ranking id="sectores" title="Sectores" hint="De los empresarios" rows={g.top.sectors} tone={TYPE_TONES[0]} />
        <Ranking id="escuelas" title="Escuelas" hint="Con más estudiantes" rows={g.top.schools} tone={TYPE_TONES[1]} />
        <Ranking id="carreras" title="Carreras" hint="De los estudiantes" rows={g.top.careers} tone={TYPE_TONES[1]} />
        <Ranking id="areas" title="Áreas de interés" hint="Lo que vinieron a ver" rows={g.top.areas ?? []} tone={TYPE_TONES[2]} />
        <Ranking
          id="intereses"
          title="Productos de interés"
          hint="Empresarios"
          rows={g.top.interests}
          tone={TYPE_TONES[2]}
        />
      </div>

      <section className={page.panel} aria-labelledby="reporte-registro">
        <div className={page.panelHead}>
          <h2 id="reporte-registro">Reporte del registro</h2>
          <button type="button" className={page.ghostButton} onClick={() => downloadRegistrationReport(r, g)}>
            <ShellIcon name="reports" size={16} />
            Descargar reporte
          </button>
        </div>
        <p className={styles.muted}>
          Registrados, asistencia por tipo y por día, empresas, sectores, escuelas y carreras en un archivo para Excel.
        </p>
      </section>
    </div>
  );
}
