# 07 — DB migration audit (SQLAlchemy → Prisma)

**Scope:** compare `backend/app.py` models with `apps/api/prisma/schema.prisma`.  
**Deploy:** none (audit + import tooling only).

## Verdict

Unified table `registrations` covers the three legacy tables with acceptable field loss for unused marketing columns. **CRITICAL:** old printed badges encode an **integer PK**, while new badges use **uuid**. Without `legacyNumericId` + scan fallback, **already-printed QRs stop validating after cutover**.

## Source models (`backend/app.py`)

| SQLAlchemy model | Table | PK | Notes |
|---|---|---|---|
| `Alumno` | `Registro_Alumnos` | `idAlumno` Int | `Correo` is `ARRAY(String)` |
| `Empresario` | `Registro_Empresarios` | `idEmpresario` Int | richest profile fields |
| `eventlisa` | `Registro_elisaCarrillo` | `idUsuario` Int (attr `idEmpresario`) | gala guest |

Shared on all three: `Nombre`, `confirmado`, `qr_code` (LargeBinary image), `asistencias`.

## Target model (`Registration` → `registrations`)

| New field | Source | Notes |
|---|---|---|
| `id` (cuid) | — | new surrogate |
| `uuid` | — | new QR identity for `/validar/{uuid}` |
| `legacyNumericId` | PK above | **required for legacy scan**; unique per `kind` |
| `kind` | table | `empresa` \| `estudiante` \| `elisa` |
| `email` | `Correo` | alumnos: first array element, lowercased |
| `nombre` … `productosInteres` | mapped columns | see matrix |
| `confirmado`, `asistencias` | same | preserved |
| `confirmationToken`, `qrPayload`, `lastScanAt` | new | Nest flow |
| `qr_code` binary | **dropped** | PDF/QR regenerated from `uuid` / legacy payload |

## Field matrix

### `Registro_Empresarios` → `kind=empresa`

| Legacy | Prisma | Status |
|---|---|---|
| `idEmpresario` | `legacyNumericId` | **mapped (CRITICAL)** |
| `Nombre` | `nombre` | mapped |
| `ApellidoPaterno` / `ApellidoMaterno` | same | mapped |
| `Cargo`, `Empresa`, `Telefono`, `Ciudad`, `CodigoPostal` | same | mapped |
| `PosicionEmpresa`, `AreaResponsabilidad` | same | mapped |
| `ProductosInteres` | `productosInteres` | mapped |
| `Correo` | `email` | mapped (unique per kind via index + import skip) |
| `confirmado`, `asistencias` | same | mapped |
| `LadaPais`, `Pais`, `CalleNumero` | — | **dropped** (not used by new forms) |
| `SectorIndustria`, `NumEmpleados`, `DecisionesCompra`, `Presupuesto`, `TiempoInversion` | — | **dropped** (legacy CRM fields) |
| `qr_code` | — | **dropped** (binary); payload reconstructed as `EMPRESARIO-{id}` |

### `Registro_Alumnos` → `kind=estudiante`

| Legacy | Prisma | Status |
|---|---|---|
| `idAlumno` | `legacyNumericId` | **mapped (CRITICAL)** |
| `Nombre` | `nombre` | mapped |
| `Correo[]` | `email` | first element |
| `confirmado`, `asistencias` | same | mapped |
| `qr_code` | — | **dropped**; payload `ALUMNO-{id}` (also bare digit in some QRs) |

### `Registro_elisaCarrillo` → `kind=elisa`

| Legacy | Prisma | Status |
|---|---|---|
| `idUsuario` | `legacyNumericId` | **mapped (CRITICAL)** |
| `Nombre`, `Telefono`, `CodigoPostal`, `Correo` | same | mapped |
| `confirmado`, `asistencias` | same | mapped |
| `qr_code` | — | **dropped**; payload `ELISA_CARRILLO-{id}` |

## CRITICAL — QR identity change

### Old (Flask)

Printed / emailed badges encode the integer PK:

| Kind | QR payload examples |
|---|---|
| empresario | `EMPRESARIO-{idEmpresario}` |
| alumno | `ALUMNO-{idAlumno}` or bare `{idAlumno}` (`generar_bytes_qr`) |
| elisa | `ELISA_CARRILLO-{idUsuario}` |

`/escanear` parses `TAG-id` or bare digits (lookup order: Empresario → Elisa → Alumno).

**Note:** Flask used `partes[0]` after `split('-')`, so `ELISA_CARRILLO-9` was mis-tagged as `ELISA` and fell through to Alumno lookup. Nest join of all-but-last segment fixes this (`ELISA_CARRILLO`).

### New (Nest)

- New registrations: `uuid` + URL `…/validar/{uuid}`.
- Scan looks up by `uuid` **or** legacy `TAG-{id}` / bare digits via `legacyNumericId`.

### Without `legacyNumericId`

**All badges already printed or emailed from Flask would fail** at the door (`Código inválido`). Re-printing every badge before an event is usually impractical.

### Mitigation (implemented)

1. Column `legacyNumericId Int?` with `@@unique([kind, legacyNumericId])`.
2. Migration `20260731010000_legacy_numeric_id`.
3. `apps/api/prisma/import-legacy.ts` copies old PKs and sets `qrPayload` to the legacy `TAG-{id}` string.
4. `ScanService` falls back: uuid → `TAG-id` → bare digit (empresa → elisa → estudiante).

**Do not run import before applying the migration**, or inserts that write `legacyNumericId` will fail.

## Import script

Path: `apps/api/prisma/import-legacy.ts`  
NPM: `npm run prisma:import-legacy` (supports `--dry-run`).

| Legacy table | `kind` | PK column → `legacyNumericId` |
|---|---|---|
| `Registro_Empresarios` | `empresa` | `idEmpresario` |
| `Registro_Alumnos` | `estudiante` | `idAlumno` |
| `Registro_elisaCarrillo` | `elisa` | `idUsuario` |

Behavior:

- Never drops/alters legacy tables.
- Skips duplicate `(email, kind)` and `(kind, legacyNumericId)`.
- Skips rows missing email, nombre, or PK.
- `--dry-run` reports counts only.

## Pre-cutover checklist (no deploy from this audit)

1. Apply Prisma migrations (including `legacy_numeric_id`) on the shared Postgres.
2. `npm run prisma:import-legacy -- --dry-run` — verify found/would-insert counts.
3. Run import for real.
4. Spot-check scan with a known printed payload (`EMPRESARIO-123`, bare digit, and a new uuid URL).
5. Keep Flask tables until door validation is confirmed.

## Gaps / follow-ups

- Dropped empresario CRM columns are not recoverable from `registrations` alone; export from legacy tables first if needed for analytics.
- Alumno multi-email arrays: only the first address is imported.
- New registrations leave `legacyNumericId` null (correct).
- Postgres unique `(kind, legacyNumericId)` allows multiple NULLs.
