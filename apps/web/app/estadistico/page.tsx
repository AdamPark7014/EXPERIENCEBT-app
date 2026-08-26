'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getApiBase } from '@/lib/api';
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

const KEY_STORAGE = 'ebt-scan-key';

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

export default function EstadisticoPage() {
  const [data, setData] = useState<Estadistico | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);
  const [claveInput, setClaveInput] = useState('');
  const [filtro, setFiltro] = useState('');

  const fetchData = useCallback(async (key: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/registrations/estadistico`, {
        headers: keyHeaders(key),
        cache: 'no-store',
      });
      if (res.status === 401) {
        storeKey('');
        setNeedsKey(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        throw new Error(`Error ${res.status} al cargar el estadístico.`);
      }
      const payload = (await res.json()) as Estadistico;
      storeKey(key);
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
    void fetchData(readStoredKey());
  }, [fetchData]);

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
        headers: keyHeaders(readStoredKey()),
        cache: 'no-store',
      });
      if (res.status === 401) {
        storeKey('');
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

  const rows = useMemo(() => {
    if (!data) return [];
    const q = filtro.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter((r) =>
      [r.nombre, r.email, r.procedencia, r.ciudad, r.estado, TIPO_LABEL[r.tipo]]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [data, filtro]);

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
          <button
            type="button"
            className={styles.btn}
            onClick={() => void fetchData(readStoredKey())}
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

          <h2 className={styles.sectionTitle}>Registros</h2>
          <input
            type="search"
            className={styles.search}
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Buscar por nombre, email, empresa…"
            aria-label="Buscar registros"
          />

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
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={8}>Sin resultados.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <p className={styles.footNote}>
            La hora de registro se muestra en hora local de México (
            {data.timeZone}), igual que en el Excel descargado.
          </p>
        </>
      ) : null}
    </main>
  );
}
