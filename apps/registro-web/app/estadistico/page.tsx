'use client';

<<<<<<< HEAD
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
=======
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
>>>>>>> cursor/print-lookup-fast
import { getApiBase } from '@/lib/api';
import { opsKeyHeaders, readOpsKey, storeOpsKey } from '@/lib/opsKey';
import styles from './page.module.scss';

type EstadisticoRow = {
  uuid: string;
  tipo: 'empresa' | 'estudiante' | 'elisa';
  nombre: string;
  email: string;
  telefono: string | null;
  procedencia: string | null;
  ciudad: string | null;
  estado: string | null;
  confirmado: boolean;
  asistencias: number;
  ultimoEscaneo: string | null;
  createdAt: string;
  fechaRegistro: string;
  horaRegistro: string;
};

type LookupRow = {
  uuid: string;
  tipo: 'empresa' | 'estudiante' | 'elisa';
  nombre: string;
  email: string;
  empresa: string | null;
  confirmado: boolean;
  secondary: string;
};

type Estadistico = {
  generatedAt: string;
  timeZone: string;
  totals: {
    total: number;
    empresa: number;
    estudiante: number;
    elisa: number;
    confirmados: number;
    pendientes: number;
    escaneados: number;
    dentro: number;
  };
  porDia: { fecha: string; total: number }[];
  rows: EstadisticoRow[];
};

<<<<<<< HEAD
=======
const KEY_STORAGE = 'ebt-scan-key';
const DEBOUNCE_MS = 220;

>>>>>>> cursor/print-lookup-fast
const TIPO_LABEL: Record<EstadisticoRow['tipo'], string> = {
  empresa: 'Empresario',
  estudiante: 'Alumno',
  elisa: 'Elisa Carrillo',
};

const TIPO_CLASS: Record<EstadisticoRow['tipo'], string> = {
  empresa: styles.tipoEmpresa,
  estudiante: styles.tipoEstudiante,
  elisa: styles.tipoElisa,
};

<<<<<<< HEAD
=======
function readStoredKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

function storeKey(key: string): void {
  try {
    if (key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    /* ignore */
  }
}

function keyHeaders(key: string): HeadersInit {
  return key ? { 'x-scan-key': key } : {};
}

function PrintIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none">
      <path
        d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 14h12v7H6v-7z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

>>>>>>> cursor/print-lookup-fast
export default function EstadisticoPage() {
  const [data, setData] = useState<Estadistico | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);
  const [claveInput, setClaveInput] = useState('');
  const [filtro, setFiltro] = useState('');
  const [lookupRows, setLookupRows] = useState<LookupRow[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchData = useCallback(async (key: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/registrations/estadistico`, {
        headers: opsKeyHeaders(key),
        cache: 'no-store',
      });
      if (res.status === 401) {
        storeOpsKey('');
        setNeedsKey(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        throw new Error(`Error ${res.status} al cargar el estadístico.`);
      }
      const payload = (await res.json()) as Estadistico;
      storeOpsKey(key);
      setNeedsKey(false);
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el estadístico.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData(readOpsKey());
  }, [fetchData]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const runLookup = useCallback(async (q: string) => {
    const needle = q.trim();
    if (needle.length < 2) {
      abortRef.current?.abort();
      setLookupRows([]);
      setLookupLoading(false);
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLookupLoading(true);

    try {
      const url = new URL(
        `${getApiBase()}/registrations/lookup`,
        window.location.origin,
      );
      url.searchParams.set('q', needle);
      const res = await fetch(url.toString(), {
        headers: keyHeaders(readStoredKey()),
        cache: 'no-store',
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      if (res.status === 401) {
        storeKey('');
        setNeedsKey(true);
        setLookupRows([]);
        return;
      }
      if (!res.ok) {
        throw new Error(`Error ${res.status} al buscar.`);
      }
      const rows = (await res.json()) as LookupRow[];
      if (!ac.signal.aborted) setLookupRows(rows);
    } catch (err) {
      if (
        ac.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo buscar.');
      setLookupRows([]);
    } finally {
      if (!ac.signal.aborted) setLookupLoading(false);
    }
  }, []);

  function onFiltroChange(value: string) {
    setFiltro(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runLookup(value);
    }, DEBOUNCE_MS);
  }

  const onSubmitKey = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void fetchData(claveInput.trim());
    },
    [claveInput, fetchData],
  );

  const downloadExcel = useCallback(async () => {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/registrations/reporte.xlsx`, {
        headers: opsKeyHeaders(readOpsKey()),
        cache: 'no-store',
      });
      if (res.status === 401) {
        storeOpsKey('');
        setNeedsKey(true);
        return;
      }
      if (!res.ok) {
        throw new Error(`Error ${res.status} al generar el reporte.`);
      }
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = /filename="?([^";]+)"?/.exec(disposition);
      const filename = match?.[1] ?? 'reporte-registros.xlsx';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el reporte.',
      );
    } finally {
      setDownloading(false);
    }
  }, []);

  const searching = filtro.trim().length >= 2;

  const rows = useMemo(() => {
    if (!data || searching) return [];
    return data.rows;
  }, [data, searching]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Estadístico de registros</h1>
          {data ? (
            <p className={styles.subtitle}>
              {data.totals.total} registros · hora local de México (
              {data.timeZone})
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          <Link href="/gafetes" className={styles.btn}>
            Imprimir gafete
          </Link>
          <button
            type="button"
            className={styles.btn}
            onClick={() => void fetchData(readOpsKey())}
            disabled={loading}
          >
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => void downloadExcel()}
            disabled={downloading || !data}
          >
            {downloading ? 'Generando…' : 'Descargar Excel'}
          </button>
        </div>
      </header>

      {error ? <p className={styles.errorMsg}>{error}</p> : null}

      {needsKey ? (
        <form className={styles.keyForm} onSubmit={onSubmitKey}>
          <label htmlFor="clave">Clave de acceso</label>
          <input
            id="clave"
            type="password"
            className={styles.keyInput}
            value={claveInput}
            onChange={(e) => setClaveInput(e.target.value)}
            placeholder="x-scan-key"
            autoFocus
          />
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
            Entrar
          </button>
        </form>
      ) : null}

      {loading && !data ? (
        <p className={styles.estadoMsg}>Cargando estadístico…</p>
      ) : null}

      {data ? (
        <>
          <section className={styles.cards} aria-label="Totales">
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.total}</span>
              <span className={styles.cardLabel}>Total</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.empresa}</span>
              <span className={styles.cardLabel}>Empresarios</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.estudiante}</span>
              <span className={styles.cardLabel}>Alumnos</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.elisa}</span>
              <span className={styles.cardLabel}>Elisa Carrillo</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>
                {data.totals.confirmados}
              </span>
              <span className={styles.cardLabel}>Confirmados</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.escaneados}</span>
              <span className={styles.cardLabel}>Escaneados</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardValue}>{data.totals.dentro}</span>
              <span className={styles.cardLabel}>Dentro ahora</span>
            </div>
          </section>

          {data.porDia.length ? (
            <>
              <h2 className={styles.sectionTitle}>Registros por día</h2>
              <div className={styles.porDia}>
                {data.porDia.map((dia) => (
                  <span key={dia.fecha} className={styles.porDiaChip}>
                    {dia.fecha}
                    <strong>{dia.total}</strong>
                  </span>
                ))}
              </div>
            </>
          ) : null}

          <h2 className={styles.sectionTitle}>Buscar para imprimir gafete</h2>
          <input
            type="search"
            className={styles.search}
            value={filtro}
            onChange={(e) => onFiltroChange(e.target.value)}
            placeholder="Nombre, email, empresa… (busca al teclear)"
            aria-label="Buscar registros para imprimir"
            autoComplete="off"
          />

          {searching ? (
            <ul className={styles.rankList}>
              {lookupLoading ? (
                <li className={styles.rankEmpty}>Buscando…</li>
              ) : null}
              {!lookupLoading &&
                lookupRows.map((r) => (
                  <li key={r.uuid} className={styles.rankItem}>
                    <div className={styles.rankBody}>
                      <div className={styles.rankHead}>
                        <strong>{r.nombre}</strong>
                        <span
                          className={`${styles.tipoBadge} ${TIPO_CLASS[r.tipo]}`}
                        >
                          {TIPO_LABEL[r.tipo]}
                        </span>
                        {!r.confirmado ? (
                          <span className={styles.pendingBadge}>Pendiente</span>
                        ) : null}
                      </div>
                      <span className={styles.rankSecondary}>
                        {r.secondary || r.email}
                      </span>
                    </div>
                    <a
                      className={styles.printIcon}
                      href={`/boleto/${encodeURIComponent(r.uuid)}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Abrir gafete para imprimir"
                      aria-label={`Imprimir gafete de ${r.nombre}`}
                    >
                      <PrintIcon />
                    </a>
                  </li>
                ))}
              {!lookupLoading && lookupRows.length === 0 ? (
                <li className={styles.rankEmpty}>Sin resultados.</li>
              ) : null}
            </ul>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Nombre</th>
                    <th>Email</th>
                    <th>Empresa / Institución</th>
                    <th>Confirmado</th>
                    <th>Asist.</th>
                    <th>Fecha de registro</th>
                    <th>Hora de registro</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.uuid}>
                      <td>
                        <span
                          className={`${styles.tipoBadge} ${TIPO_CLASS[r.tipo]}`}
                        >
                          {TIPO_LABEL[r.tipo]}
                        </span>
                      </td>
                      <td>{r.nombre}</td>
                      <td>{r.email}</td>
                      <td>{r.procedencia ?? '—'}</td>
                      <td>{r.confirmado ? 'Sí' : 'No'}</td>
                      <td>{r.asistencias}</td>
                      <td>{r.fechaRegistro}</td>
                      <td className={styles.hora}>{r.horaRegistro}</td>
                      <td>
                        <a
                          className={styles.printIconInline}
                          href={`/boleto/${encodeURIComponent(r.uuid)}`}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir gafete"
                          aria-label={`Imprimir gafete de ${r.nombre}`}
                        >
                          <PrintIcon />
                        </a>
                      </td>
                    </tr>
                  ))}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={9}>Sin resultados.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}

          <p className={styles.footNote}>
            La hora de registro se muestra en hora local de México (
            {data.timeZone}), igual que en el Excel descargado. La búsqueda
            tipada usa el índice del servidor y cancela peticiones viejas.
          </p>
        </>
      ) : null}
    </main>
  );
}
