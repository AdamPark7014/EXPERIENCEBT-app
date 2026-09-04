# Smoke — búsqueda e impresión de gafetes

Rama: `cursor/gafete-search-print`. Sin cutover DNS.

## Prerrequisitos

1. Aplicar migración trigram en la DB de **registro** (no la boletera principal):

```bash
cd apps/registro-api
pnpm prisma:deploy
# o: npx prisma migrate deploy
```

Migración: `20260904140000_registration_search_trgm` (`pg_trgm` + `unaccent` + GIN).

2. `SCAN_API_KEY` configurada (o vacía en local abierto).
3. `registro-api` + `registro-web` arriba.

## API

```bash
# Typeahead (rankeado, max 20)
curl -sS -H "x-scan-key: $SCAN_API_KEY" \
  "http://localhost:4001/api/registrations/search?q=garcia&limit=20" | jq .

# PDF gafete (inline)
curl -sS -H "x-scan-key: $SCAN_API_KEY" \
  -o /tmp/gafete.pdf \
  "http://localhost:4001/api/registrations/<UUID>/badge.pdf"
```

Ajusta el puerto al de `registro-api` en tu `.env` / compose.

Ranking esperado: código/folio exacto > email exacto > prefijo email > prefijo nombre > teléfono/empresa > fuzzy.

## UI

1. Abrir `/gafetes` en registro-web (footer home + link desde estadístico).
2. Entrar con `x-scan-key` si aplica (misma clave que escanear/estadístico).
3. Escribir ≥2 caracteres → typeahead debounced (~180 ms) con `AbortController`.
4. Sticky search + botón × + filas grandes (nombre / folio·email) + **PRINT**.
5. Enter, toque de fila o PRINT → PDF + diálogo de impresión.
6. Sin red: banner “Sin conexión”; sin hits: “Sin resultados…”. Skeleton al cargar.
7. PDA: tipografía grande, botón PRINT min ~3.75rem, search sticky.

## Tests unitarios

```bash
cd apps/registro-api
pnpm test -- src/registrations/search.util.test.ts
```
