# 22 — Import parity hyper-audit (Flask models ↔ Prisma import)

**Date:** 2026-07-31  
**Scope:** `backend/app.py` models vs `apps/api/prisma/schema.prisma` + `apps/api/prisma/import-legacy.ts`  
**Workspaces:** `C:/dev/Registro-eventos-app` and OneDrive `Registro-eventos-app` (kept in sync)  
**Deploy:** **none**. No deletes. SSH live column inventory attempted (host timeout); source of truth = Flask models.

---

## Overall verdict: **PASS** (after fixes)

Previous gap: empresa CRM/address columns and alumno secondary emails were **dropped on import** (schema had no home).  
**Fix (additive):** `legacyPayload JSONB` + `RegistrationKind` enum migration `20260731020000_legacy_payload_and_kind_enum`. Import now SELECTs and stores those fields; `--sync` refreshes `confirmado`/`asistencias`/`qrPayload`; `--backfill-payload` fills NULL bags on already-imported rows.

---

## Cross-cutting

| Check | Verdict | Notes |
|---|---|---|
| `legacyNumericId` uniqueness `@@unique([kind, legacyNumericId])` | **PASS** | Migration `20260731010000_legacy_numeric_id`; import skips duplicate PK per kind |
| `confirmado` fidelity | **PASS** | Mapped on insert; `--sync` re-applies by `legacyNumericId`; null → false (Flask default) |
| `asistencias` fidelity | **PASS** | Mapped on insert; `--sync` re-applies; null → 0 (Flask default) |
| QR payload reconstruction | **PASS** | `EMPRESARIO-{id}` / `ALUMNO-{id}` / `ELISA_CARRILLO-{id}` written to `qrPayload` |
| Binary `qr_code` | **PASS (intentional drop)** | Regenerable from uuid / legacy payload; not required for door scan |
| Live SSH `\d` inventory | **SKIP** | `147.182.128.128` TCP timeout from this agent host; model columns used instead |

---

## `Registro_Empresarios` → `kind=empresa`

| Legacy field | Target | Verdict |
|---|---|---|
| `idEmpresario` | `legacyNumericId` | **PASS** |
| `Nombre` | `nombre` | **PASS** |
| `ApellidoPaterno` | `apellidoPaterno` | **PASS** |
| `ApellidoMaterno` | `apellidoMaterno` | **PASS** (kept on import; new form may omit) |
| `Correo` | `email` | **PASS** (lowercased) |
| `Telefono` | `telefono` | **PASS** |
| `Empresa` | `empresa` | **PASS** |
| `Cargo` | `cargo` | **PASS** |
| `Ciudad` | `ciudad` | **PASS** |
| `CodigoPostal` | `codigoPostal` | **PASS** (kept on import; new form may omit) |
| `PosicionEmpresa` | `posicionEmpresa` | **PASS** |
| `AreaResponsabilidad` | `areaResponsabilidad` | **PASS** |
| `ProductosInteres` | `productosInteres` | **PASS** |
| `confirmado` | `confirmado` | **PASS** |
| `asistencias` | `asistencias` | **PASS** |
| `LadaPais` | `legacyPayload.LadaPais` | **PASS** (was FAIL → fixed) |
| `Pais` | `legacyPayload.Pais` | **PASS** (was FAIL → fixed) |
| `CalleNumero` | `legacyPayload.CalleNumero` | **PASS** (was FAIL → fixed) |
| `SectorIndustria` | `legacyPayload.SectorIndustria` | **PASS** (was FAIL → fixed) |
| `NumEmpleados` | `legacyPayload.NumEmpleados` | **PASS** (was FAIL → fixed) |
| `DecisionesCompra` | `legacyPayload.DecisionesCompra` | **PASS** (was FAIL → fixed) |
| `Presupuesto` | `legacyPayload.Presupuesto` | **PASS** (was FAIL → fixed) |
| `TiempoInversion` | `legacyPayload.TiempoInversion` | **PASS** (was FAIL → fixed) |
| `qr_code` | — | **PASS (intentional drop)** |

---

## `Registro_Alumnos` → `kind=estudiante`

| Legacy field | Target | Verdict |
|---|---|---|
| `idAlumno` | `legacyNumericId` | **PASS** |
| `Nombre` | `nombre` | **PASS** |
| `Correo[0]` | `email` | **PASS** |
| `Correo[1…]` | `legacyPayload.correos` / `correosExtra` | **PASS** (was FAIL → fixed) |
| `confirmado` | `confirmado` | **PASS** |
| `asistencias` | `asistencias` | **PASS** |
| `qr_code` | — | **PASS (intentional drop)** |

---

## `Registro_elisaCarrillo` → `kind=elisa`

| Legacy field | Target | Verdict |
|---|---|---|
| `idUsuario` | `legacyNumericId` | **PASS** |
| `Nombre` | `nombre` | **PASS** |
| `Correo` | `email` | **PASS** |
| `Telefono` | `telefono` | **PASS** |
| `CodigoPostal` | `codigoPostal` | **PASS** |
| `confirmado` | `confirmado` | **PASS** |
| `asistencias` | `asistencias` | **PASS** |
| `qr_code` | — | **PASS (intentional drop)** |
| provenance | `legacyPayload.sourceTable` / `sourcePk` | **PASS** |

---

## Remaining soft gaps (documented, not cutover blockers)

| Gap | Severity | Mitigation |
|---|---|---|
| Duplicate `(email, kind)` without matching `legacyNumericId` is skipped | medium | Door QR needs `legacyNumericId`; run `prisma:backfill-legacy` / `--sync` after Nest-first inserts with same email |
| `qr_code` PNG bytes not copied | low | Regenerable; scan uses payload string / uuid |
| New Nest rows leave `legacyPayload` NULL | expected | Only legacy CRM/address needs the bag |
| SSH live `\d` not confirmed this run | low | Re-run readonly `\d` on droplet when network allows; models match Flask source |

---

## Files changed

| File | Change |
|---|---|
| `apps/api/prisma/schema.prisma` | `RegistrationKind` enum; additive `legacyPayload Json?`; indexes on `(kind, confirmado)` and `createdAt` |
| `apps/api/prisma/migrations/20260731020000_legacy_payload_and_kind_enum/migration.sql` | Additive migration (enum + JSONB + indexes) |
| `apps/api/prisma/import-legacy.ts` | SELECT CRM fields; write `legacyPayload`; `--sync` for confirmado/asistencias; `--backfill-payload` for NULL bags |
| `scripts/audits/22-import-parity.md` | This audit |

Synced to both workspaces. **Do not deploy** from this audit.
