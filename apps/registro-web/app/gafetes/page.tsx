'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import Link from 'next/link';
import {
  GafeteSearchError,
  printGafetePdf,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_CHARS,
  searchGafetes,
  secondaryLine,
  type GafeteSearchHit,
} from '@/lib/gafeteSearch';
import { readOpsKey, storeOpsKey } from '@/lib/opsKey';
import styles from './page.module.scss';

const LISTBOX_ID = 'gafetes-search-results';

const TIPO_LABEL: Record<string, string> = {
  empresa: 'Empresario',
  estudiante: 'Alumno',
  elisa: 'Elisa',
};

const MATCH_LABEL: Record<string, string> = {
  exact_code: 'Código / folio',
  exact_email: 'Email exacto',
  email_prefix: 'Email',
  name_prefix: 'Nombre',
  phone: 'Teléfono',
  company: 'Empresa',
  uuid_fragment: 'UUID',
  fuzzy_name: 'Nombre ≈',
};

export default function GafetesSearchPage() {
  const inputId = useId();
  const [needsKey, setNeedsKey] = useState(false);
  const [claveInput, setClaveInput] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'' | 'empresa' | 'estudiante' | 'elisa'>('');
  const [results, setResults] = useState<GafeteSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [printingUuid, setPrintingUuid] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(async (q: string, key: string, kindFilter: string) => {
    const trimmed = q.trim();
    abortRef.current?.abort();
    if (trimmed.length < SEARCH_MIN_CHARS) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);

    try {
      const hits = await searchGafetes(
        trimmed,
        key,
        ctrl.signal,
        kindFilter || undefined,
      );
      storeOpsKey(key);
      setNeedsKey(false);
      setResults(hits);
      setActiveIndex(0);
      setSearched(true);
    } catch (err) {
      if (err instanceof GafeteSearchError && err.code === 'aborted') return;
      if (err instanceof GafeteSearchError && err.code === 'auth') {
        storeOpsKey('');
        setNeedsKey(true);
        setResults([]);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'No se pudo buscar.',
      );
      setResults([]);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const key = readOpsKey();
    const handle = window.setTimeout(() => {
      void runSearch(query, key, kind);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query, kind, runSearch]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [needsKey]);

  const printBadge = useCallback(async (hit: GafeteSearchHit) => {
    setPrintingUuid(hit.uuid);
    setError(null);
    setToast(null);
    try {
      await printGafetePdf(hit.uuid, readOpsKey());
      setToast(`Gafete listo: ${hit.nombre}`);
    } catch (err) {
      if (err instanceof GafeteSearchError && err.code === 'auth') {
        storeOpsKey('');
        setNeedsKey(true);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'No se pudo imprimir el gafete.',
      );
    } finally {
      setPrintingUuid(null);
    }
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!results.length) {
      if (e.key === 'Enter') {
        e.preventDefault();
        void runSearch(query, readOpsKey(), kind);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const hit = results[activeIndex];
      if (hit) void printBadge(hit);
      return;
    }
    if (e.key === 'Escape') {
      setQuery('');
      setResults([]);
      setSearched(false);
    }
  };

  const onSubmitKey = (e: React.FormEvent) => {
    e.preventDefault();
    storeOpsKey(claveInput.trim());
    setNeedsKey(false);
    void runSearch(query, claveInput.trim(), kind);
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Ops · registro</p>
          <h1 className={styles.title}>Imprimir gafete</h1>
          <p className={styles.subtitle}>
            Busca por nombre, email, teléfono, empresa, folio o UUID. Enter
            imprime el resultado activo.
          </p>
        </div>
        <nav className={styles.nav} aria-label="Ops">
          <Link href="/escanear" className={styles.navLink}>
            Escanear
          </Link>
          <Link href="/estadistico" className={styles.navLink}>
            Estadístico
          </Link>
        </nav>
      </header>

      {toast ? (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      ) : null}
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
          <button type="submit" className={styles.btnPrimary}>
            Entrar
          </button>
        </form>
      ) : (
        <section className={styles.searchSticky} aria-label="Búsqueda">
          <label htmlFor={inputId} className={styles.searchLabel}>
            Buscar asistente
          </label>
          <div className={styles.searchRow}>
            <input
              ref={inputRef}
              id={inputId}
              type="search"
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Nombre, email, teléfono, empresa, folio…"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={LISTBOX_ID}
              aria-activedescendant={
                results[activeIndex]
                  ? `gafete-hit-${results[activeIndex]!.uuid}`
                  : undefined
              }
              aria-autocomplete="list"
            />
            {loading ? (
              <span className={styles.spinner} aria-label="Buscando">
                …
              </span>
            ) : null}
          </div>
          <div className={styles.kindRow} role="group" aria-label="Tipo">
            {(
              [
                { value: '', label: 'Todos' },
                { value: 'empresa', label: 'Empresarios' },
                { value: 'estudiante', label: 'Alumnos' },
                { value: 'elisa', label: 'Elisa' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value || 'all'}
                type="button"
                className={`${styles.kindChip} ${
                  kind === chip.value ? styles.kindChipActive : ''
                }`}
                onClick={() => setKind(chip.value)}
                aria-pressed={kind === chip.value}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <p className={styles.hint}>
            ↑↓ navegar · Enter imprimir · Esc limpiar · debounce{' '}
            {SEARCH_DEBOUNCE_MS}ms
          </p>

          {loading && query.trim().length >= SEARCH_MIN_CHARS && !results.length ? (
            <ul className={styles.skeleton} aria-hidden>
              <li />
              <li />
              <li />
            </ul>
          ) : null}

          {!loading &&
          searched &&
          query.trim().length >= SEARCH_MIN_CHARS &&
          !results.length ? (
            <p className={styles.empty} role="status">
              Sin resultados
            </p>
          ) : null}

          {results.length > 0 ? (
            <ul
              id={LISTBOX_ID}
              className={styles.results}
              role="listbox"
              aria-label="Resultados"
            >
              {results.map((hit, index) => {
                const active = index === activeIndex;
                const printing = printingUuid === hit.uuid;
                return (
                  <li
                    key={hit.uuid}
                    id={`gafete-hit-${hit.uuid}`}
                    role="option"
                    aria-selected={active}
                    className={`${styles.result} ${active ? styles.resultActive : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                  >
                    <button
                      type="button"
                      className={styles.resultMain}
                      onClick={() => void printBadge(hit)}
                      disabled={printing}
                    >
                      <span className={styles.resultName}>{hit.nombre}</span>
                      <span className={styles.resultMeta}>
                        {secondaryLine(hit)}
                      </span>
                      <span className={styles.resultTags}>
                        <span className={styles.tag}>
                          {TIPO_LABEL[hit.kind] ?? hit.kind}
                        </span>
                        <span className={styles.tagMuted}>
                          {MATCH_LABEL[hit.matchKind] ?? hit.matchKind}
                        </span>
                        {hit.confirmado ? null : (
                          <span className={styles.tagWarn}>Sin confirmar</span>
                        )}
                      </span>
                    </button>
                    <div className={styles.resultActions}>
                      <Link
                        href={`/boleto/${encodeURIComponent(hit.uuid)}`}
                        className={styles.boletoBtn}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver
                      </Link>
                      <button
                        type="button"
                        className={styles.printBtn}
                        onClick={() => void printBadge(hit)}
                        disabled={printing}
                      >
                        {printing ? '…' : 'Imprimir'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      )}
    </main>
  );
}
