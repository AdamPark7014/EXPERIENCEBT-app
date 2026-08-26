# 00 — GO / NO-GO (production cutover)

**Date:** 2026-07-30  
**Workspace:** `Registro-eventos-app`  
**Target host (explicit ban):** `147.182.128.128`  
**Mode:** Verdict only — **no deploy**

---

## Overall verdict: **NO-GO** (staging rehearsal advanced; prod cutover still blocked)

Local E2E smoke **PASS**. Droplet staging on **8080** is up beside Flask (see `14-staging-rehearsal.md`): Flask still owns 80/443, legacy import 31/31, register/confirm/scan/salida/legacy QR proven on staging. Production cutover of `experiencebt.com.mx` remains **blocked** until B3 prod secrets + image bake + soak + explicit cutover go-ahead.

**DO NOT DEPLOY to `147.182.128.128` until every blocker below is cleared and signed off.**

---

## Audit scorecard

Status reflects **current repo reality** after post-audit fixes (not the original harsh draft alone). Original audit text is left as historical evidence.

| Audit file | Original audit | Current status | Notes |
|---|---|---|---|
| `01-routes-parity.md` | **FAIL** | **PARTIAL** | Nginx no longer steals `/confirmar` `/escanear` `/validar`. `modo=salida` now implemented. Still not drop-in Flask parity: `/` is marketing not alumno form; legacy POSTs return JSON not HTML; legacy `/css/*` gone. |
| `02-email-flow.md` | **FAIL** (mitigated in-repo) | **PASS** (code) | Confirm-link on create → badge on confirm is implemented. Runtime Brevo/worker on prod host **not** proven. |
| `03-scan-parity.md` | **FAIL** (mitigated in-repo) | **PARTIAL** | Dual UUID + `legacyNumericId` lookup + **salida** (`ScanDto.modo` + ScannerPanel toggle) exist. Useless for printed Flask badges without successful import/backfill. |
| `04-empresa-form.md` | **PASS** | **PASS** | Brief requirements met; accepted legacy field drops documented. |
| `05-estudiante-elisa.md` | **FAIL** | **PARTIAL** | Email + nginx + legacy DTO validation fixed. Soft gaps remain (Elisa CP DTO weak; ConfirmLanding already-confirmed UX). |
| `06-infra-cutover.md` | **FAIL** | **FAIL** (tooling mitigated) | Staging compose + inventory + runbooks + cutover overlay **in repo**. Volume/SSL/ports/Flask coexistence / rollback **rehearsal still OPEN**. **Deploy blocker.** |
| `07-db-migration.md` | **CRITICAL** (tooling mitigated) | **PARTIAL** | Schema + migrations + `import-legacy` / backfill ready (`13-migrations-ok` PASS). Migration/import **not** executed or door-tested on target DB. **Deploy blocker** if any printed Flask badges must scan. |
| `08-security.md` | **PASS** (+ WARN) | **PASS** (code harden) | Prod `docker-compose.yml` now requires `POSTGRES_PASSWORD` / `DATABASE_URL` / `SECRET_KEY` (`:?`). Dev/staging may still default weak DB password. Live prod `.env` on droplet **not** proven (B3). |
| `09-nginx-split.md` | **FAIL** → fixed in-repo | **PASS** (config) | `default.conf` routes UI to Next, `/api` + `registro_*` + health/docs to Nest. Not smoke-tested behind real TLS on the droplet. |
| `11-build-green.md` | — | **PASS** | shared / api / web builds exit 0 (verify-only; no deploy). |
| `12-live-volume-inventory.md` | — | **PASS** (readonly) | Live Compose project `sistema-registro-eventos`; volumes `*_postgres_data`, `*_certbot_etc`, `*_certbot_var` recorded. Informs B1; does **not** clear B1. |
| `13-migrations-ok.md` | — | **PASS** (schema) | Init + `legacy_numeric_id` match schema. Does **not** clear B2 execution. |
| `30-schema-professional.md` | — | **PASS** (schema) | `legacyPayload` + `RegistrationKind` enum + indexes. Staging migrate **not** applied (no verified SSH). |
| `../audit-checklist.md` | Mixed | **PARTIAL** | Checklist P0 nginx + P1 mail/boleto called out; those code gaps are addressed — infra/import/smoke gates remain. |

**Tally (current):** 6 PASS · 4 PARTIAL · 1 FAIL · 0 GO-ready.  
*(PASS count includes new audits 11–13; product audits alone: 3 PASS · 4 PARTIAL · 1 FAIL.)*

---

## Blockers — MUST fix before any production deploy

These are non-negotiable. Soft product deltas (marketing `/`, PDF vs HTML badge, accepted empresa field drops) are **not** listed here.

### B1 — Infra coexistence on the droplet (CRITICAL) — **OPEN** (tooling ready)

From `06-infra-cutover.md`. Starting the new Compose stack on `147.182.128.128` without a rehearsal will fight live `nginx_registro_proxy` for **80/443**, may attach an **empty** `postgres_data` volume (wrong Compose project prefix), and may boot nginx against **empty** certbot volumes → HTTPS death.

**Code / docs progress (not a clear):**

| Item | Evidence | Status |
|---|---|---|
| Live volume names recorded | `12-live-volume-inventory.md` | **DONE** |
| Staging stack (8080/8443, isolated volumes) | `docker-compose.staging.yml` (`registro-staging`, `registro_staging_*`) | **DONE** (file) |
| Cutover cert volume overlay | `infra/docker/docker-compose.cutover.yml` → external `sistema-registro-eventos_certbot_*` | **DONE** (file) |
| Staging + rollback runbooks | `scripts/runbooks/cutover-staging.md`, `scripts/runbooks/rollback.md` | **DONE** (docs) |
| Cutover checklist updated for staging | `scripts/cutover-checklist.md` | **DONE** (docs) |

Must still have before switch:

1. Off-box `pg_dump` of live DB; restore tested once.
2. Explicit strategy: new volume + import **or** external named volume with migrate plan — never `down -v`.
3. Same Let’s Encrypt volumes the live proxy uses, mounted into new nginx; `nginx -t` / handshake proven.
4. New stack healthy on **alternate ports** (`8080`/`8443`) via staging compose while Flask still owns 80/443.
5. Documented stop order for Flask nginx → new nginx; Flask app kept stopped-not-deleted for rollback soak.
6. Worker + Redis up; one real (or dry-run) mail job completed.

### B2 — Legacy data + printed QR identity (CRITICAL) — **OPEN**

From `03-scan-parity.md` / `07-db-migration.md`. Code accepts `legacyNumericId` / `TAG-id`, and migrations validate (`13-migrations-ok`), but:

1. Apply Prisma migrations including `20260731010000_legacy_numeric_id` on the cutover DB.
2. Run `import-legacy` (dry-run then real); spot-check `EMPRESARIO-{id}`, bare digits, `ELISA_CARRILLO-{id}`, and a new `/validar/{uuid}`.
3. Rows imported **before** the column / without backfill remain unscannable.

**Without this, already-printed Flask badges fail at the door.**

### B3 — Production secrets (HIGH) — **OPEN** (compose harden done)

From `08-security.md`.

**Code progress:** Root `docker-compose.yml` fails fast without `POSTGRES_PASSWORD`, `DATABASE_URL`, and `SECRET_KEY` (`${VAR:?…}`). `.env.example` documents no-legacy-password on shared hosts. Weak defaults remain only in `docker-compose.dev.yml` / staging DB fallback.

**Still required on the host:** Production (and any shared-host staging) `.env` must set strong unique `POSTGRES_PASSWORD`, matching `DATABASE_URL`, `SECRET_KEY`, and real `API_KEYY`. Empty Brevo key = silent “mail skipped” in prod.

### B4 — End-to-end smoke on non-prod binding (HIGH) — **OPEN** (script ready)

**Code progress:** `scripts/e2e-smoke.mjs` + `scripts/e2e-smoke.md` cover local API happy-path (health → register → confirm → scan → duplicate).

Prove behind the fixed nginx split on **staging / alternate ports** (still not done on the droplet):

- `GET /escanear` → Next scanner HTML (not Nest `{ ok, ready }`)
- Scanner → `POST /api/scan` (entrada + salida)
- `GET /confirmar/<token>` → Next → `GET /api/registrations/confirm/<token>` → badge mail queued
- `GET /validar/<uuid>` → Next auto-scan
- `POST /registro_*` still hits Nest
- Worker processes `confirmation-link` then `badge`

### B5 — Explicit operator go-ahead

No deploy until B1–B4 are checked off in writing. Prefer staging/alternate ports first.

---

## Fixed after audits were written (do not re-open as code blockers)

These were FAIL in early audit text; verified present in the current tree:

| Fix | Evidence |
|---|---|
| **Nginx API/Web split** | `infra/nginx/default.conf` — `/api`, `registro_*`, health/docs → Nest; `/` (incl. `/escanear`, `/confirmar*`, `/validar*`) → Next. See `09-nginx-split.md`. |
| **Email confirm → badge** | `enqueueConfirmationLink` on create; `enqueueBadge` after `confirmByToken`; jobs `confirmation-link` / `badge`. See `02-email-flow.md`. |
| **Legacy DTO validation** | `legacyAlumno` / `legacyEmpresario` / `legacyElisa` run `assertValidDto(...)` — incomplete legacy bodies no longer persist empty required fields. |
| **`/boleto` page** | `apps/web/app/boleto/[uuid]/page.tsx` (+ module SCSS) exists for confirm redirect. |
| **Salida mode** | `ScanDto.modo`, `ScanService` decrement / `Sin entrada previa`, `ScannerPanel` Entrada/Salida toggle. See `03-scan-parity.md`. |
| **Prod secrets fail-fast** | `docker-compose.yml` `${POSTGRES_PASSWORD:?…}`, `${DATABASE_URL:?…}`, `${SECRET_KEY:?…}`. |
| **Staging Compose** | `docker-compose.staging.yml` — project `registro-staging`, ports 8080/8443, isolated volumes. |
| **Cutover volume overlay** | `infra/docker/docker-compose.cutover.yml` — external live certbot volumes. |
| **E2E smoke script** | `scripts/e2e-smoke.mjs` / `scripts/e2e-smoke.md` (local API path). |
| **Runbooks** | `scripts/runbooks/cutover-staging.md`, `scripts/runbooks/rollback.md`. |
| **Live inventory** | `scripts/audits/12-live-volume-inventory.md` (readonly SSH). |

Related in-repo mitigations (still need ops proof):

| Mitigation | Status |
|---|---|
| Scan dual lookup + `legacyNumericId` migration + import script | Code **PASS**; cutover execution **OPEN** (B2) |
| Empresa form brief (no Estudiante, no talleres, wizard/badge) | **PASS** (`04`) |
| Staging / alternate-port stack file + runbook | Files **PASS**; rehearsal **OPEN** (B1 / B4) |
| Production Compose secret require | Code **PASS**; host `.env` **OPEN** (B3) |

---

## Non-blockers / accepted debt (harsh but honest)

Do **not** treat these as silent GO criteria, but they alone do not justify holding a rehearsed cutover once B1–B4 clear — **if** product owners accept them:

- Home `/` is a hub, not legacy `alumnos.html` at `/`.
- Legacy form POST aliases return JSON, not Flask HTML success pages.
- Badge mail is HTML/QR, not legacy PDF attachment.
- Empresa CRM/address fields intentionally dropped per new brief.
- Estudiante requires apellido + teléfono (legacy alumno did not) — enforced now on alias too.
- Open scan endpoints (no staff auth) unless `SCAN_API_KEY` set — acceptable only if network-restricted.
- Residual: devices that still **POST** `/escanear` (not `/api/scan`) hit Next after the nginx fix.
- Staging compose still allows weak DB password fallback for local rehearsal — override in `.env.staging` on shared hosts.

---

## Gate checklist (all required for GO)

- [ ] B1 volume / SSL / ports / rollback **rehearsal** done (inventory + staging files alone ≠ clear)
- [ ] B2 migrate + import + printed-QR spot-check done
- [ ] B3 production `.env` secrets set on host (compose harden alone ≠ clear)
- [ ] B4 alternate-port (or staging) E2E smoke green (local `e2e-smoke.mjs` alone ≠ clear)
- [ ] Worker + Redis confirmed processing mail
- [ ] Explicit human go-ahead recorded
- [ ] **Still:** do not touch `147.182.128.128` until the above

Until then: **NO-GO. DO NOT DEPLOY to 147.182.128.128.**

---

## Sources

- `scripts/audit-checklist.md`
- `scripts/audits/01-routes-parity.md` … `09-nginx-split.md`, `11-build-green.md`, `12-live-volume-inventory.md`, `13-migrations-ok.md`
- `docker-compose.staging.yml`, `docker-compose.yml`, `infra/docker/docker-compose.cutover.yml`
- `scripts/e2e-smoke.md`, `scripts/runbooks/cutover-staging.md`, `scripts/runbooks/rollback.md`
- Spot-check of scan salida (`scan.service.ts` / `ScannerPanel.tsx`), mail/registrations services, `apps/web/app/boleto/[uuid]/`
