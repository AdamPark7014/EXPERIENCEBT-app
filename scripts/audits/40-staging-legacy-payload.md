# 40 — Staging legacyPayload + RegistrationKind migrate / backfill

**Date:** 2026-07-31  
**Host:** `root@147.182.128.128`  
**Scope:** **staging only** (`registro_staging_*`, `/opt/registro-eventos-app`, port **8080**)  
**Forbidden:** live Flask DB/volumes, `docker compose down -v`, delete old folders, touch **80/443**

---

## Verdict: **PASS**

| Step | Status |
|---|---|
| Sync `schema.prisma` + migration `20260731020000_legacy_payload_and_kind_enum` + `import-legacy.ts` | **PASS** |
| `prisma migrate deploy` on `registro_staging_api` | **PASS** (no P3005) |
| Import `--backfill-payload` (with `--sync` flag; backfill path ran) | **PASS** — **31** rows updated |
| empresa `legacyPayload` non-null | **PASS** — **14/14** |
| Flask still on **80/443** | **PASS** — `nginx_registro_proxy` up; HTTP 301 / HTTPS 200 |
| Live volume `sistema-registro-eventos_postgres_data` | **UNTOUCHED** |
| `docker compose down -v` / folder deletes | **NOT RUN** |

---

## What was synced

Source (byte-identical): `C:\dev\Registro-eventos-app` ↔ OneDrive workspace.

| Local path | Remote |
|---|---|
| `apps/api/prisma/schema.prisma` | `/opt/registro-eventos-app/...` then `docker cp` → `registro_staging_api:/app/apps/api/prisma/` |
| `apps/api/prisma/import-legacy.ts` | same |
| `apps/api/prisma/migrations/20260731020000_legacy_payload_and_kind_enum/migration.sql` | same |

---

## Migrate

```text
docker exec registro_staging_api sh -lc 'cd /app/apps/api && npx prisma migrate deploy'
```

Result:

```text
Applying migration `20260731020000_legacy_payload_and_kind_enum`
All migrations have been successfully applied.
```

`_prisma_migrations` on **staging** DB:

| migration_name | finished_at (UTC) |
|---|---|
| `20260731000000_init` | 2026-07-31 04:56:10 |
| `20260731010000_legacy_numeric_id` | 2026-07-31 04:56:19 |
| `20260731020000_legacy_payload_and_kind_enum` | 2026-07-31 05:18:40 |

Schema checks on **staging** `bd_pruebas`:

- Column `legacyPayload` → `jsonb`
- Column `kind` → `USER-DEFINED` (`RegistrationKind` enum present)

---

## Backfill / import

First `ts-node` attempt failed (`TS5109` moduleResolution / NodeNext) because the API image has no `apps/api/tsconfig.json` bind. Workaround (staging container env only):

```text
docker exec -e TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  registro_staging_api sh -lc \
  'cd /app/apps/api && npx ts-node --transpile-only prisma/import-legacy.ts --backfill-payload --sync'
```

Output:

```text
Legacy payload backfill — filling NULL legacyPayload on existing rows
[backfill Registro_Empresarios → kind=empresa] candidates=14, updated=14, skippedEmpty=0
[backfill Registro_Alumnos → kind=estudiante] candidates=15, updated=15, skippedEmpty=0
[backfill Registro_elisaCarrillo → kind=elisa] candidates=2, updated=2, skippedEmpty=0
Done. Updated 31 rows with legacyPayload.
```

### Counts after backfill

| kind | total | with `legacyPayload` |
|---|---:|---:|
| empresa | 14 | **14** |
| estudiante | 19 | **15** |
| elisa | 2 | **2** |

**estudiante 4 NULL payloads:** Nest smoke/door-test rows (no `legacyNumericId`):

- `door-test-214aa7da84@example.com`
- `staging.final.1785473877@example.com`
- `staging.modo.1785473989@example.com`
- `staging.scan.1785473894@example.com`

Expected — not Flask legacy imports.

### Sample empresa rows (`legacyPayload` non-null)

| legacyNumericId | email | sample keys |
|---:|---|---|
| 1 | ihkdtsoz@immenseignite.info | `LadaPais`, `Pais`, `CalleNumero`, `sourceTable`, `sourcePk` |
| 2 | keling_1988@hotmail.com | same |
| 3 | jennife574@aol.com | same |
| 4 | chrispcrane34@gmail.com | same |
| 5 | tjsimons.ccs@gmail.com | same |

(`SectorIndustria` null on these samples — absent/empty in staging dump source, not an import miss.)

---

## Flask / live safety

| Check | Evidence |
|---|---|
| `nginx_registro_proxy` | Up; `0.0.0.0:80->80`, `0.0.0.0:443->443` |
| curl `:80` / `:443` on host | `flask80=301`, `flask443=200` |
| Live volume | `sistema-registro-eventos_postgres_data` still present |
| Live DB `legacyPayload` on `registrations` | **0** matching columns (Nest migration **not** applied to live Flask Postgres) |
| Staging stack | `registro_staging_*` still on **8080** only; health `{"ok":true,"db":true,"redis":true}` |

No live compose restart, no volume rm, no `down -v`, no Flask folder deletes.

---

## Notes / follow-ups

1. **Image bake:** API image lacks `tsconfig.json` → prefer baking `TS_NODE_COMPILER_OPTIONS` or shipping `tsconfig` / `tsx` for `prisma:import-legacy` on future images.
2. **CalleNumero** values like `THIS.VALUE.TOUPPERCASE()"` are in the **legacy source dump**, not introduced by backfill.
3. Production cutover still **NO-GO** until existing B3 / soak / cutover gates clear (`00-GO-NOGO.md`, `36-data-migration-GO.md`).
