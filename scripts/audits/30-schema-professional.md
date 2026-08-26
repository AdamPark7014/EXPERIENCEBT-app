# 30 — Schema professional completeness vs legacy data

**Scope:** `apps/api/prisma/schema.prisma` vs Flask models in `backend/app.py`.  
**Mode:** schema + migration + import tooling. **No production deploy.**  
**Staging migrate:** skipped — SSH host `hetzner-nexara` still has placeholder IP; only apply against `registro_staging_db` when a verified SSH session exists.

## Verdict: **PASS** (schema hardened; apply migration before next import)

Dropped empresa CRM/address fields are no longer lost on import: they land in nullable JSON `legacyPayload`. `kind` is a closed Postgres enum. Indexes cover confirmation filters and chronological listing. Binary `qr_code` remains intentionally omitted (regenerable).

## Changes shipped

| Item | Detail |
|---|---|
| Migration | `20260731020000_legacy_payload_and_kind_enum` |
| Column | `legacyPayload JSONB?` — soft bag for dropped legacy fields + source provenance |
| Enum | `RegistrationKind` (`empresa` \| `estudiante` \| `elisa`) replaces free-form `kind` TEXT |
| Indexes | `(kind, confirmado)`, `(createdAt)` — keep existing `(email, kind)` and unique `(kind, legacyNumericId)` |
| Import | `import-legacy.ts` SELECT + stores soft fields; `--backfill-payload` fills NULL on prior imports |

## Review matrix

### Enums vs strings

| Field | Before | After | Rationale |
|---|---|---|---|
| `kind` | `String` | `RegistrationKind` enum | Closed set of 3 channels; rejects typos at DB layer |
| CRM / address optionals | free strings / arrays | stay as mapped columns **or** JSON soft fields | First-class only where Nest forms still collect them |
| `posicionOtro` | nullable string | unchanged | New-form only (not in Flask); keep as column |

**Decision:** enum for `kind` only. Open-vocabulary fields (`ciudad`, `cargo`, `SectorIndustria`, etc.) stay strings / string arrays / JSON — promoting them to enums would invent a catalog the legacy DB never enforced.

### Indexes

| Index | Purpose | Status |
|---|---|---|
| `uuid` UNIQUE | badge / `/validar` identity | keep |
| `confirmationToken` UNIQUE | confirm links | keep |
| `(email, kind)` | uniqueness checks + lookup | keep |
| `(kind, legacyNumericId)` UNIQUE | printed Flask QR fallback | keep |
| `(kind, confirmado)` | unconfirmed queues / ops filters | **added** |
| `(createdAt)` | chronological admin lists | **added** |
| `qrPayload` | — | **not indexed** (scan uses `uuid` / `legacyNumericId`) |

### Soft fields for dropped empresa columns

Legacy `Registro_Empresarios` columns **not** used by Nest forms (documented in `07-db-migration.md`) were previously **dropped on import**. They are now preserved:

| Legacy column | First-class column? | Soft store |
|---|---|---|
| `LadaPais` | no | `legacyPayload.LadaPais` |
| `Pais` | no | `legacyPayload.Pais` |
| `CalleNumero` | no | `legacyPayload.CalleNumero` |
| `SectorIndustria` | no | `legacyPayload.SectorIndustria` |
| `NumEmpleados` | no | `legacyPayload.NumEmpleados` |
| `DecisionesCompra` | no | `legacyPayload.DecisionesCompra` |
| `Presupuesto` | no | `legacyPayload.Presupuesto` |
| `TiempoInversion` | no | `legacyPayload.TiempoInversion` |
| `qr_code` (LargeBinary) | no | **not stored** (regenerate from `uuid` / legacy QR tag) |

Provenance keys always included when a payload is written:

```json
{
  "sourceTable": "Registro_Empresarios",
  "sourcePk": { "idEmpresario": 123 },
  "Pais": "México",
  "SectorIndustria": ["Manufactura"]
}
```

### Alumno / Elisa soft data

| Source | Soft store |
|---|---|
| `Registro_Alumnos.Correo[]` extras | `legacyPayload.correos` + `correosExtra` when length > 1; always `sourceTable` / `sourcePk` |
| `Registro_elisaCarrillo` | provenance only (all collected fields already map 1:1) |

## Why JSON instead of nullable columns

- Soft CRM fields are unused by Nest DTOs / UI — first-class columns would bloat the hot path forever.
- JSON keeps one migration, one import path, and leaves room for unexpected legacy columns without more ALTERs.
- Analytics/export can still `legacyPayload->>'Pais'` when needed.

## Apply (local / staging only)

```bash
# From apps/api — requires DATABASE_URL pointing at the target DB
npx prisma migrate deploy

# Fresh import (writes legacyPayload)
npm run prisma:import-legacy -- --dry-run
npm run prisma:import-legacy

# Rows already imported before this migration:
npm run prisma:import-legacy -- --backfill-payload --dry-run
npm run prisma:import-legacy -- --backfill-payload
```

**Staging gate:** if SSH is available, run `migrate deploy` **only** against DB name `registro_staging_db` (Compose project `registro-staging`). **Do not** run against production `bd_pruebas` / live Flask Postgres without an explicit cutover go-ahead.

**This audit did not SSH** (host config still placeholder / no verified staging session).

## Pre-cutover checks

1. `prisma validate` green (done locally).
2. Apply `20260731020000_legacy_payload_and_kind_enum` on staging DB only.
3. Spot-check: `SELECT kind, "legacyNumericId", "legacyPayload" FROM registrations WHERE kind = 'empresa' LIMIT 5;`
4. Re-confirm scan still resolves `EMPRESARIO-{id}` via `legacyNumericId`.
5. Keep Flask tables until door validation is signed off.

## Gaps / non-goals

- `qr_code` PNG blobs not copied (size + regenerable).
- Nest app code does not read `legacyPayload` (by design — soft archive).
- Prisma client regenerate may need a quiet local `npx prisma generate` if the query engine DLL is locked by a running Nest process.
- Does **not** clear production cutover blockers in `00-GO-NOGO.md`.
