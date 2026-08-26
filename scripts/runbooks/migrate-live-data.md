# Zero data-loss DB migrate — Live Flask → Nest Prisma

**Purpose:** Copy every live registration into Nest `registrations` **without** wiping Flask Postgres, **without** `docker compose down -v`, and **without** touching production **80/443**.

**This runbook does not cut over public traffic.** Flask keeps `nginx_registro_proxy` on 80/443. Staging Nest stays on **8080** (`/opt/registro-eventos-app`).

**Live inventory (readonly, 2026-07-31):**

| Source | Value |
|--------|--------|
| Live compose dir | `/opt/sistema-registro-eventos` |
| Live Postgres container | `postgres_registro_db` |
| Live DB / user | `bd_pruebas` / `postgres` |
| **Protected volume** | **`sistema-registro-eventos_postgres_data`** |
| Staging root | `/opt/registro-eventos-app` |
| Staging compose | `docker-compose.staging.yml` (`name: registro-staging`) |
| Staging DB container | `registro_staging_db` |
| Staging volume | `registro_staging_pg` (safe to rebuild) |
| Staging HTTP | `:8080` only |
| Live row counts (sample) | empresarios **14**, alumnos **15**, elisa **2** |

Related docs:

- `scripts/runbooks/cutover-staging.md` — bring Nest up beside Flask
- `scripts/audits/07-db-migration.md` — field matrix + QR identity
- `scripts/audits/12-live-volume-inventory.md` — exact volume names
- `scripts/migrate-legacy-note.md` — import/backfill CLI summary

---

## Hard rules (read before any command)

1. **Never** `docker compose down -v` on either project.
2. **Never** `docker volume rm sistema-registro-eventos_postgres_data` (or any mutation that recreates it empty).
3. **Never** `pg_restore --clean` into `postgres_registro_db` / the live volume.
4. **Never** point Nest staging at the live volume for this migrate (`external: true` on live Postgres stays **commented out** in `infra/docker/docker-compose.cutover.yml`).
5. **Never** rebind Nest nginx to **80/443** here — that is a separate production switch.
6. Staging volume `registro_staging_pg` **may** be wiped/rebuilt; live volume **may not**.
7. Prefer operator SSH. Agents must stay **readonly** unless explicitly authorized.

---

## Strategy (copy-out, never attach live volume)

```
Live Flask Postgres ──pg_dump──► backup file ──pg_restore──► staging Nest Postgres
                                      │
                                      ▼
                         prisma migrate deploy  (adds registrations)
                                      │
                                      ▼
                         import-legacy [--sync]
                                      │
                                      ▼
                         verify-legacy --fail-on-mismatch
```

Flask keeps serving production. Nest rehearses on **8080** with a **full copy** of the data. Legacy tables stay in the staging DB after restore (untouched by import). Printed QRs keep working because import stores `legacyNumericId` + `qrPayload` (`EMPRESARIO-{id}`, …).

---

## 0. Preflight (readonly)

```bash
# Both stacks must be up; Flask still owns 80/443
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'

docker volume ls | grep -E 'postgres|registro|sistema'

# Must still list:
#   sistema-registro-eventos_postgres_data
#   registro_staging_pg   (staging; optional until first up)

curl -sI https://experiencebt.com.mx/ | head -n 5
curl -sI http://127.0.0.1:8080/ | head -n 5
```

Record live counts (baseline for verification):

```bash
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -Atc "
SELECT 'empresarios', COUNT(*) FROM \"Registro_Empresarios\"
UNION ALL SELECT 'alumnos', COUNT(*) FROM \"Registro_Alumnos\"
UNION ALL SELECT 'elisa', COUNT(*) FROM \"Registro_elisaCarrillo\";"
```

Write the three numbers into the ticket. Example from 2026-07-31: `14 / 15 / 2`.

---

## 1. Backup live DB (off-box)

```bash
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_DIR=/root/backups/registro
mkdir -p "$BACKUP_DIR"

docker exec postgres_registro_db \
  pg_dump -U postgres -d bd_pruebas -Fc \
  > "$BACKUP_DIR/bd_pruebas_pre_migrate_${STAMP}.dump"

docker exec postgres_registro_db \
  pg_dump -U postgres -d bd_pruebas \
  > "$BACKUP_DIR/bd_pruebas_pre_migrate_${STAMP}.sql"

sha256sum "$BACKUP_DIR"/bd_pruebas_pre_migrate_${STAMP}.* \
  > "$BACKUP_DIR/bd_pruebas_pre_migrate_${STAMP}.sha256"

ls -lh "$BACKUP_DIR"/bd_pruebas_pre_migrate_${STAMP}.*
```

**Gate:** dump exists, checksum saved, copy off-box (`scp` from operator laptop).

Confirm live volume still present:

```bash
docker volume ls | grep sistema-registro-eventos_postgres_data
```

---

## 2. Ensure staging Nest is up on 8080

If not already running:

```bash
cd /opt/registro-eventos-app
# .env.staging must point DATABASE_URL at Compose service `db`, NOT live Postgres
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
```

Confirm:

| Container | Port |
|-----------|------|
| `nginx_registro_proxy` | **80/443** (Flask) |
| `registro_staging_nginx` | **8080** only |
| `postgres_registro_db` | internal |
| `registro_staging_db` | internal |

---

## 3. Optional: rebuild **staging** DB only (never live)

If staging `registrations` is polluted / missing legacy tables, wipe **only** `registro_staging_pg`:

```bash
cd /opt/registro-eventos-app
docker compose -f docker-compose.staging.yml --env-file .env.staging stop api worker web nginx
docker compose -f docker-compose.staging.yml --env-file .env.staging stop db

# FORBIDDEN against live: docker volume rm sistema-registro-eventos_postgres_data
docker volume rm registro_staging_pg

docker compose -f docker-compose.staging.yml --env-file .env.staging up -d
# wait until registro_staging_db healthy
```

---

## 4. Restore dump into **staging** Postgres only

```bash
STAMP=...   # same stamp as backup, or pick the dump file
DUMP=/root/backups/registro/bd_pruebas_pre_migrate_${STAMP}.dump

docker cp "$DUMP" registro_staging_db:/tmp/backup.dump

# --clean affects STAGING DB contents only (registro_staging_pg)
docker exec -u postgres registro_staging_db \
  pg_restore -U postgres -d bd_pruebas --clean --if-exists --no-owner \
  /tmp/backup.dump

# Expect legacy tables present:
docker exec registro_staging_db psql -U postgres -d bd_pruebas -Atc \
  "SELECT table_name FROM information_schema.tables
   WHERE table_schema='public' AND table_name LIKE 'Registro_%' ORDER BY 1;"
```

**Forbidden:** any `pg_restore` targeting `postgres_registro_db`.

---

## 5. Apply Prisma migrations (staging)

Creates/updates `registrations` **alongside** legacy tables (does not drop them).

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx prisma migrate deploy --schema=prisma/schema.prisma
# If cwd inside image is /app/apps/api, the above is correct.
# Fallback from host monorepo with DATABASE_URL pointing at staging:
#   cd /opt/registro-eventos-app/apps/api && npx prisma migrate deploy
```

Confirm both migration folders applied, including `20260731010000_legacy_numeric_id`:

```bash
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c \
  '\d+ registrations'
# Expect column: legacyNumericId
```

---

## 6. Import legacy → `registrations`

Scripts live under `apps/api/prisma/`:

| Script | NPM | Role |
|--------|-----|------|
| `import-legacy.ts` | `prisma:import-legacy` | Insert rows; optional `--sync` |
| `backfill-legacy-ids.ts` | `prisma:backfill-legacy` | Fill NULL `legacyNumericId` |
| `verify-legacy-import.ts` | `prisma:verify-legacy` | Read-only count + payload checks |

### 6a. Dry-run

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/import-legacy.ts --dry-run
```

Expect `found` ≈ live counts; `would insert` ≈ found (on a fresh staging DB).

### 6b. Real import

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/import-legacy.ts
```

### 6c. Delta / re-run (asistencias & confirmado)

Safe to re-run. Without `--sync`, existing `(kind, legacyNumericId)` rows are skipped. With `--sync`, those rows refresh `confirmado`, `asistencias`, and `qrPayload`:

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/import-legacy.ts --sync
```

### 6d. Backfill (only if older import left NULL legacy IDs)

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/backfill-legacy-ids.ts --dry-run

docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/backfill-legacy-ids.ts
```

---

## 7. Verification (required gate)

### 7a. Automated (inside staging DB that holds legacy + registrations)

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging \
  exec api npx ts-node --transpile-only prisma/verify-legacy-import.ts \
  --sample 10 --fail-on-mismatch
```

Must exit **0**. Orphans must be **0** for each kind.

### 7b. Live vs staging counts (operator dual-query)

```bash
echo '=== LIVE ==='
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -Atc "
SELECT 'empresarios', COUNT(*) FROM \"Registro_Empresarios\"
UNION ALL SELECT 'alumnos', COUNT(*) FROM \"Registro_Alumnos\"
UNION ALL SELECT 'elisa', COUNT(*) FROM \"Registro_elisaCarrillo\";"

echo '=== STAGING registrations (with legacyNumericId) ==='
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "
SELECT kind,
       COUNT(*) AS n,
       COUNT(\"legacyNumericId\") AS with_legacy,
       COUNT(*) FILTER (WHERE \"legacyNumericId\" IS NULL) AS missing_legacy
FROM registrations
GROUP BY kind
ORDER BY kind;"
```

**Pass criteria:**

| Kind | Live table | Staging `kind` | Rule |
|------|------------|----------------|------|
| empresa | `Registro_Empresarios` | `empresa` | `with_legacy` ≥ live count |
| estudiante | `Registro_Alumnos` | `estudiante` | same |
| elisa | `Registro_elisaCarrillo` | `elisa` | same |

(`registrations` total may be **higher** than live if Nest-only rows were created on staging — that is OK. Orphan **legacy** rows are **not** OK.)

### 7c. Sample `EMPRESARIO-{id}` scan keys (SQL)

```bash
# Pick first 5 live empresario IDs
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -Atc \
  "SELECT \"idEmpresario\" FROM \"Registro_Empresarios\" ORDER BY 1 LIMIT 5;"

# For each ID N, staging must resolve:
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "
SELECT \"legacyNumericId\", \"qrPayload\", email, confirmado, asistencias
FROM registrations
WHERE kind = 'empresa' AND \"legacyNumericId\" IN (1,2,3,4,5)
ORDER BY 1;"
```

Expect `qrPayload` = `EMPRESARIO-1`, `EMPRESARIO-2`, …

Also spot-check alumno / elisa:

```sql
-- ALUMNO-{id}
SELECT "legacyNumericId", "qrPayload" FROM registrations
WHERE kind='estudiante' ORDER BY 1 LIMIT 5;

-- ELISA_CARRILLO-{id}
SELECT "legacyNumericId", "qrPayload" FROM registrations
WHERE kind='elisa' ORDER BY 1 LIMIT 5;
```

### 7d. HTTP scan smoke on staging (8080) — no 80/443 change

```bash
# Health
curl -sS http://127.0.0.1:8080/health

# Replace N with a real EMPRESARIO id from §7c
# (requires SCAN API key header if ScanApiKeyGuard is enabled — see .env.staging)
curl -sS -X POST http://127.0.0.1:8080/api/scan \
  -H 'Content-Type: application/json' \
  -d '{"code":"EMPRESARIO-1"}'
```

Expect a successful resolve (not “Código inválido”). Repeat for `ALUMNO-{id}` and `ELISA_CARRILLO-{id}`.

### 7e. Full SQL checklist file

See `scripts/sql/verify-legacy-cutover.sql` (run statements against the appropriate container).

---

## 8. Final delta before any future traffic switch

Still **do not** cut 80/443 in this runbook. When operators later schedule production switch:

1. Brief write freeze on Flask registrations (or accept a short delta window).
2. New `pg_dump` from live → restore path **or** table-level copy into staging.
3. `import-legacy.ts --sync` (inserts new PKs + refreshes asistencias/confirmado).
4. `verify-legacy-import.ts --fail-on-mismatch`.
5. Only then follow a **separate** nginx cutover runbook.

Until that day: keep both volumes; Flask remains source of truth for public traffic.

---

## 9. Rollback / safety

| Situation | Action |
|-----------|--------|
| Staging import wrong | Rebuild `registro_staging_pg` only (§3); re-restore; re-import |
| Suspect live DB | Restore from §1 dump into a **throwaway** container — never overwrite live volume blindly |
| Accidental Nest on 80/443 | `scripts/runbooks/rollback.md` |
| Volume missing from `docker volume ls` | **Stop.** Do not recreate empty. Restore from backup / DigitalOcean snapshot |

Forbidden forever in this procedure:

```bash
# FORBIDDEN
docker compose down -v
docker volume rm sistema-registro-eventos_postgres_data
pg_restore ... postgres_registro_db   # targeting live
```

---

## 10. Exit checklist

- [ ] Off-box `pg_dump` + sha256
- [ ] `sistema-registro-eventos_postgres_data` still listed
- [ ] Flask still on 80/443; Nest still on 8080
- [ ] Staging has legacy tables + `registrations.legacyNumericId`
- [ ] Import (+ optional `--sync`) completed
- [ ] `verify-legacy-import --fail-on-mismatch` exit 0
- [ ] Live counts ≤ staging `with_legacy` per kind
- [ ] Sample `EMPRESARIO-{id}` / `ALUMNO-{id}` / `ELISA_CARRILLO-{id}` resolve
- [ ] No `down -v`, no live volume wipe, no 80/443 cutover
