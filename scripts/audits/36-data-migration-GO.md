# 36 — Data migration GO / NO-GO

**Date:** 2026-07-31  
**Workspace:** `Registro-eventos-app` (OneDrive)  
**Mode:** Verdict only — **no deploy**, **no Flask tree deletion**  
**Related:** `00-GO-NOGO.md`, `07-db-migration.md`, `13-migrations-ok.md`, `14-staging-rehearsal.md`, `scripts/migrate-legacy-note.md`

---

## Overall verdict: **NO-GO** for production cutover / Flask archival

Staging rehearsal advanced data-migration confidence on **8080 only**. That does **not** clear production cutover, live-DB import on the cutover volume, media/DB checksum gates, B3 secrets, or soak.

**DO NOT delete** `backend/`, `frontend/`, `css/`, `gafetes_guardados/`, or related Flask folders until **both** media and DB checksum gates below are **PASS** and signed off.

---

## Known staging status (8080) — facts only

| Fact | Status | Evidence |
|---|---|---|
| Staging Nest/Next on **8080** beside live Flask | **KNOWN** | `14-staging-rehearsal.md` |
| Flask still owns **80/443** (`experiencebt.com.mx`) | **KNOWN** | Live `nginx_registro_proxy`; staging does not bind public HTTPS |
| Legacy import into **staging** DB | **DONE earlier** | **31/31** rows with `legacyNumericId` |
| Staging smoke (register / confirm / scan / salida / legacy QR) | **PASS** (staging only) | `14-staging-rehearsal.md` |
| Live Postgres volume (`sistema-registro-eventos_postgres_data`) | **UNTOUCHED** by staging | Isolated `registro_staging_pg` |
| Production cutover of 80/443 | **NO-GO** | Blocked on B3 + soak (+ remaining B1/B2 cutover execution) |

Staging import **31/31** proves the *tooling path* on an isolated DB. It is **not** a production data-migration GO.

---

## Data migration GO criteria (all required)

Treat every box as **mandatory**. Soft product debt (marketing `/`, JSON vs HTML POSTs, PDF vs HTML badge) is out of scope here.

### D1 — Schema on the cutover target DB

- [ ] Prisma migrations applied on the **cutover** Postgres (not only staging): init + `20260731010000_legacy_numeric_id`
- [ ] `Registration.legacyNumericId` present; `@@unique([kind, legacyNumericId])` enforced
- [ ] No import run before the legacy-id migration (or backfill completed if any early import left NULLs)

### D2 — Row import + identity integrity

- [ ] Off-box `pg_dump` of live Flask DB taken **before** cutover import; checksum recorded
- [ ] `import-legacy` dry-run counts match expected legacy table totals (or documented skips)
- [ ] Real import on cutover DB: row counts reconcile (expected ≈ imported + intentional skips)
- [ ] Every imported door-relevant row has non-null `legacyNumericId` + legacy-shaped `qrPayload` (`EMPRESARIO-{id}`, `ALUMNO-{id}` / bare digit, `ELISA_CARRILLO-{id}`)
- [ ] Spot-check scan: at least one of each kind that must work at the door (or document “kind empty in source”)
- [ ] New UUID path still works (`/validar/{uuid}`) alongside legacy payloads

**Staging note:** 31/31 on `:8080` satisfies a **rehearsal** of D2 only. Re-run and re-check on the **production cutover** DB before claiming D2 PASS.

### D3 — DB checksum / reconcile gate (HARD)

- [ ] Source vs target reconcile written down: per-kind counts, sample PKs → `legacyNumericId`, sample emails, `confirmado` / `asistencias`
- [ ] Dump checksum (and preferably a second copy off-box) verified readable
- [ ] No `docker compose down -v` on live or cutover volumes at any point in this gate

**Until D3 is PASS: data migration = NO-GO.**

### D4 — Media checksum gate (HARD)

Protected / host media that must survive cutover (inventory from `12-live-volume-inventory.md` / `migrate-legacy-note.md`):

- `backend/gafetes/`
- `gafetes_guardados/` (and Elisa / print dirs if present on host)
- Any badge/QR paths the door or ops still need

Gate:

- [ ] Inventory of media paths on the live host recorded
- [ ] Copy or volume plan for Nest `api_gafetes` / `api_uploads` (or explicit “regenerate-only; PDFs archived”) signed by ops
- [ ] Checksums (or equivalent hash/size manifest) of protected media **before** any archive/move of Flask folders
- [ ] Post-copy (or post-archive) checksums match the pre-move manifest

**Until D4 is PASS: DO NOT delete or `git mv` away Flask folders.**

### D5 — Flask tree retention (HARD stop)

**Explicit rule:**

> **DO NOT delete** Flask folders (`backend/`, `frontend/`, `css/`, and protected gafete/PDF trees) until **D3 (DB checksum)** and **D4 (media checksum)** both PASS.

Also:

- [ ] Flask app/containers **stopped-not-deleted** through rollback soak after any 80/443 switch
- [ ] Archive to `legacy/` only after D3+D4+soak; never bulk-delete protected assets

### D6 — Does not clear production cutover alone

Even if D1–D5 were PASS, production cutover remains **NO-GO** until parent gates clear (see `00-GO-NOGO.md`):

- [ ] **B3** — production `.env` secrets on host (strong unique `POSTGRES_PASSWORD` / `DATABASE_URL` / `SECRET_KEY` / real `API_KEYY` / Brevo)
- [ ] **Soak** — staging (or alternate-port) soak complete; operator go-ahead recorded
- [ ] B1 rehearsal leftovers (cert mount, stop order, never `down -v`)
- [ ] Explicit human cutover go-ahead

---

## Current scorecard (conservative)

| Gate | Status | Notes |
|---|---|---|
| D1 schema (staging) | **PASS** (staging) | Proven on `registro_staging_pg` |
| D1 schema (cutover/prod volume) | **OPEN** | Not executed on live cutover DB |
| D2 import (staging) | **PASS** (staging) | **31/31** earlier on 8080 |
| D2 import (cutover/prod) | **OPEN** | Staging ≠ prod |
| D3 DB checksum gate | **OPEN** | Rehearsal dump exists; cutover reconcile not signed |
| D4 media checksum gate | **OPEN** | No signed media manifest → Flask delete **forbidden** |
| D5 Flask tree retention | **IN FORCE** | Folders must remain |
| D6 B3 + soak | **OPEN** | Prod cutover **NO-GO** |

**Data-migration GO for production:** **NO**  
**Permission to delete Flask folders:** **NO**  
**Permission to switch 80/443:** **NO** (parent `00-GO-NOGO`)

---

## Do not

- Do not treat staging **31/31** as production import GO.
- Do not delete `backend/`, `frontend/`, `css/`, or gafete/PDF trees before D3+D4 PASS.
- Do not switch `experiencebt.com.mx` 80/443 until B3 secrets + soak (+ remaining infra gates).
- Do not `docker compose down -v` on live or staging projects.
- Do not deploy root `docker-compose.yml` onto the droplet while Flask still owns 80/443 without the cutover runbook.

---

## Sources

- `scripts/audits/00-GO-NOGO.md`
- `scripts/audits/07-db-migration.md`
- `scripts/audits/12-live-volume-inventory.md`
- `scripts/audits/13-migrations-ok.md`
- `scripts/audits/14-staging-rehearsal.md`
- `scripts/migrate-legacy-note.md`
- `scripts/cutover-checklist.md`
- `apps/api/prisma/import-legacy.ts`
