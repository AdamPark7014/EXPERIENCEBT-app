# 37 — confirmado parity (live Flask ↔ staging Nest)

**Date:** 2026-07-31  
**Scope:** Preserve `confirmado` from legacy into `registrations` on **staging only** (`registro_staging_db`).  
**Host:** `147.182.128.128`  
**Mode:** Live = **SELECT only**. Staging SELECT + corrective sync of door-critical fields only.  
**Related:** `07-db-migration.md`, `14-staging-rehearsal.md`, `22-import-parity.md`, `scripts/sql/verify-legacy-cutover.sql`, `apps/api/prisma/import-legacy.ts`

---

## Overall verdict: **PASS**

| Gate | Status | Notes |
|---|---|---|
| Import maps `confirmado` on insert | **PASS** | No code bug; `asBool` + INSERT already correct |
| Live true/false SELECT | **PASS** | Captured below |
| Staging imported true/false | **PASS** | Matches live after sync |
| JOIN mismatch (confirmado) | **PASS** | **0 / 0 / 0** after staging sync |
| `import-legacy.ts` code change | **N/A** | No import bug found |
| Staging corrective sync | **DONE** | SQL equivalent of `--sync` (confirmado + asistencias from legacy tables) |

**No production cutover. No writes to live Flask DB / volume.**

---

## Live SELECT (`postgres_registro_db` / `bd_pruebas`)

| Source | true_n | false_n | null_n | total |
|---|---:|---:|---:|---:|
| `Registro_Empresarios` | **2** | **12** | 0 | 14 |
| `Registro_Alumnos` | **4** | **11** | 0 | 15 |
| `Registro_elisaCarrillo` | **2** | **0** | 0 | 2 |
| **Combined** | **8** | **23** | 0 | **31** |

---

## Staging before fix (`registro_staging_db`)

Imported (`legacyNumericId IS NOT NULL`):

| kind | true_n | false_n | total |
|---|---:|---:|---:|
| empresa | **3** | 11 | 14 |
| estudiante | 4 | 11 | 15 |
| elisa | 2 | 0 | 2 |

JOIN `COALESCE(legacy.confirmado,false) IS DISTINCT FROM r.confirmado`:

| kind | mismatch |
|---|---:|
| empresa | **1** |
| estudiante | 0 |
| elisa | 0 |

Root cause (not an import bug): staging smoke flipped **`EMPRESARIO-3`**:

| Side | confirmado | asistencias |
|---|---|---:|
| Live / staging legacy | **f** | 0 |
| Staging `registrations` (pre-fix) | **t** | 5 |

Matches `14-staging-rehearsal.md` (“Legacy QR `EMPRESARIO-3` PASS entrada after confirmado=true”).  
Wider door-field drift (asistencias) also present: empresa 1, estudiante 1, elisa 2 rows differed on confirmado **or** asistencias before sync.

Staging also had Nest-only rows (`origin=new`, estudiante 4) — excluded from parity aggregates.

Note: `RegistrationKind` enum **not** present on staging yet (`EXISTS … = f`). TS `import-legacy --sync` (CAST to enum) would fail until `20260731020000_legacy_payload_and_kind_enum` is applied. Used SQL sync instead.

---

## Staging sync (authorized, staging only)

```sql
-- For each kind: UPDATE registrations FROM legacy table
-- SET confirmado = COALESCE(legacy.confirmado, false),
--     asistencias = COALESCE(legacy.asistencias, 0)
-- WHERE (kind, legacyNumericId) match AND values differ
```

Result: `UPDATE 1` (empresa) + `UPDATE 1` (estudiante) + `UPDATE 2` (elisa).

---

## Staging after fix

JOIN confirmado mismatches: **0 / 0 / 0**.

Imported true/false (matches live):

| kind | true_n | false_n | total |
|---|---:|---:|---:|
| empresa | **2** | **12** | 14 |
| estudiante | **4** | **11** | 15 |
| elisa | **2** | **0** | 2 |

`EMPRESARIO-3` restored: `confirmado=f`, `asistencias=0`, `qrPayload=EMPRESARIO-3`.

---

## Mental join (verified)

```
LIVE confirmado counts  ==  STAGING legacy table counts  ==  STAGING registrations
                                                           (WHERE legacyNumericId IS NOT NULL)
```

| Combined true | Combined false |
|---:|---:|
| 8 | 23 |

---

## Import code

**No bug in `import-legacy.ts`.** First import preserved `confirmado`; staging drift came from smoke scans/updates.  
`--sync` remains the supported re-apply path once the enum migration is on staging.

Tooling hardened this audit:

| File | Change |
|---|---|
| `apps/api/prisma/verify-legacy-import.ts` | Reports confirmado JOIN mismatches + true/false counts |
| `scripts/sql/verify-legacy-cutover.sql` | A5 live totals; B7 mismatch; B8 imported totals |
| `scripts/audits/37-confirmado-parity.md` | This file |

---

## Operator re-check

```bash
# Live SELECT only
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -c "
SELECT 'Registro_Empresarios', COUNT(*) FILTER (WHERE confirmado IS TRUE), COUNT(*) FILTER (WHERE confirmado IS FALSE)
FROM \"Registro_Empresarios\"
UNION ALL SELECT 'Registro_Alumnos', COUNT(*) FILTER (WHERE confirmado IS TRUE), COUNT(*) FILTER (WHERE confirmado IS FALSE)
FROM \"Registro_Alumnos\"
UNION ALL SELECT 'Registro_elisaCarrillo', COUNT(*) FILTER (WHERE confirmado IS TRUE), COUNT(*) FILTER (WHERE confirmado IS FALSE)
FROM \"Registro_elisaCarrillo\";"

# Staging JOIN must stay 0
docker exec registro_staging_db psql -U postgres -d bd_pruebas -f - <<'SQL'
-- see scripts/sql/verify-legacy-cutover.sql B7
SQL
```

After applying enum migration on staging, prefer:

```bash
docker exec -w /app/apps/api registro_staging_api \
  npx ts-node --transpile-only prisma/import-legacy.ts --sync
```
