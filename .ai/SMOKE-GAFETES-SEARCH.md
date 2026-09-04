# Smoke — búsqueda e impresión de gafetes

Rama: `cursor/gafete-search-print`. Worktree: `EXPERIENCEBT-app-gafete-search`. Sin cutover DNS.

## Prerrequisitos

1. Aplicar migración en la DB de **registro** (no la boletera principal):

```bash
cd apps/registro-api
pnpm prisma:deploy
```

Migración: `20260904140000_registration_search_trgm`
- `CREATE EXTENSION IF NOT EXISTS pg_trgm` + `unaccent`
- GIN trigram indexes + btree `lower(nombre)`, `lower(email)`, `telefono`

2. `SCAN_API_KEY` configurada (o vacía en local abierto).
3. `registro-api` + `registro-web` arriba.

## API

```bash
# Typeahead rankeado, slim fields, max 20
curl -sS -H "x-scan-key: $SCAN_API_KEY" \
  "http://localhost:4001/api/registrations/search?q=garcia&kind=empresa&limit=20" | jq .

# PDF gafete (inline)
curl -sS -H "x-scan-key: $SCAN_API_KEY" \
  -o /tmp/gafete.pdf \
  "http://localhost:4001/api/registrations/<UUID>/badge.pdf"
file /tmp/gafete.pdf   # debe ser PDF
```

Ajusta el puerto al de `registro-api` en tu `.env` / compose.

**Ranking:** exact email > code/uuid/folio > email prefix > name prefix > phone prefix > company > fuzzy.

**No** debe devolver el dump completo de `/estadistico` — solo filas slim (uuid, kind, nombre, email, telefono, procedencia, confirmado, legacyNumericId, matchKind, score).

## UI

1. Abrir `/buscar-gafete` o `/gafetes` (alias). Links en home footer + estadístico.
2. Entrar con `x-scan-key` si aplica (misma clave que escanear/estadístico).
3. Escribir ≥2 caracteres → typeahead debounce **200ms** + `AbortController`.
4. Chips de tipo (`kind=`). Filas PDA: tipografía grande, sticky search, botón **IMPRIMIR**.
5. Enter / IMPRIMIR → PDF + diálogo de impresión; **Boleto** abre `/boleto/<uuid>`.
6. Sin hits: “Sin resultados”. Skeleton al cargar.

## Tests unitarios

```bash
cd apps/registro-api
node --require ts-node/register/transpile-only --test src/registrations/search.util.test.ts
```
