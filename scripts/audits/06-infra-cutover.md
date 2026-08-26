# Audit 06 — Infra cutover (legacy Docker → Nest/Next Compose)

**Status:** AUDIT ONLY  
**Date:** 2026-07-30  
**Scope:** Compare live stack at `/opt/sistema-registro-eventos` (knowledge from prior readonly server inspection) vs repo `docker-compose.yml` + `infra/nginx/default.conf`.  
**Action taken:** None on server. **No SSH deploy. No production changes.**

---

## DO NOT DEPLOY

**DO NOT DEPLOY to production until the other audits (routes, data, API, web, env, etc.) PASS.**

This document catalogs cutover risks only. Bringing up the new Compose stack on the droplet **will** fight the live Flask stack for ports 80/443 and can orphan or replace Postgres/Let’s Encrypt volumes if project names differ.

Prefer: staging host, or same host on **alternate ports** (`8080`/`8443`) with Flask still owning `80`/`443`, until readiness is proven.

---

## Side-by-side

| Concern | Legacy (live, `/opt/sistema-registro-eventos`) | New (`docker-compose.yml`) |
|--------|-----------------------------------------------|----------------------------|
| App | `flask_registro_app` — Gunicorn → Flask `:5000` | `registro_api` `:4000` + `registro_web` Next `:3000` + `registro_worker` |
| Proxy | `nginx_registro_proxy` — **all** traffic → `web:5000` | `registro_nginx` — split: API locations → `api:4000`, `/` → `web:3000` |
| DB | `postgres_registro_db` (Postgres 16, `bd_pruebas`) | `registro_db` (Postgres 16-alpine, same DB name by default) |
| Cache / jobs | None | `registro_redis` + BullMQ worker |
| Network | `registro-network` | `registro-net` |
| Host ports | **80, 443** on nginx | **80, 443** on nginx |
| Cert mounts | Named/SSL Let’s Encrypt volume + ACME webroot (certbot pattern) | Named volumes `certbot_etc`, `certbot_var` |
| Data volume (short name) | `postgres_data` | `postgres_data` |
| Compose project dir | `/opt/sistema-registro-eventos` | Unspecified (new clone path/name changes volume **prefix**) |

Legacy flow: `Internet → nginx:80/443 → Flask:5000 → Postgres`.  
New flow: `Internet → nginx:80/443 → { Next:3000 \| Nest:4000 } → Postgres` (+ Redis/worker for mail).

Sources: prior server map; local `docker-compose.yml`, `infra/nginx/default.conf`, `infra/docker/docker-compose.prod.yml`, `infra/README.md`, `scripts/cutover-checklist.md`.

---

## Risk matrix

| # | Risk | Severity | Verdict |
|---|------|----------|---------|
| 1 | Postgres volume name / project-prefix mismatch | **CRITICAL** | FAIL until volume plan documented |
| 2 | SSL cert paths / empty certbot volumes | **CRITICAL** | FAIL until certs proven mounted |
| 3 | Port 80/443 conflicts with live nginx | **HIGH** | FAIL if both stacks start |
| 4 | Flask containers still running | **HIGH** | Must stop/scale down before switch |
| 5 | Missing / wrong Next proxy (pages vs API) | **HIGH** | PARTIAL — conf exists but path split is dangerous |
| 6 | Worker + Redis required for mail | **HIGH** | FAIL cutover if worker down |
| 7 | Rollback plan incomplete without backups | **HIGH** | Required before any switch |

---

## 1. Data volume `postgres_data` name change

**Risk:** Compose short name is `postgres_data` on both stacks, but Docker’s **real** volume name is `{project}_{volume}`.

- Legacy project directory → project name typically `sistema-registro-eventos` → volume ≈ `sistema-registro-eventos_postgres_data`.
- New stack from a different folder / `-p` name (e.g. `registro-eventos-app`) → **new empty** volume ≈ `registro-eventos-app_postgres_data`.

**Consequences:**

- Fresh empty Postgres → **all registration data “gone”** from the app’s POV (still on the old volume until deleted).
- Same project name reusing the old volume → Nest/Prisma schema on Flask tables without migrate/import → **broken queries / partial overwrite**.
- Accidental `docker volume rm` during cleanup → **irreversible data loss**.

**Mitigations (before any deploy):**

1. `pg_dump` off-box (see `scripts/cutover-checklist.md`).
2. `docker volume ls | grep postgres` and record the exact live volume name.
3. Either:
   - Externalize: `external: true` + `name: sistema-registro-eventos_postgres_data` **only** with a deliberate migrate/import plan, or
   - Keep a **new** volume, restore dump / run `import-legacy`, never delete the old volume until soak ends.
4. Do **not** run `docker compose down -v` on either stack.

**Audit status:** OPEN — must confirm live volume name on cutover day (readonly `docker volume ls` is enough).

---

## 2. SSL certificate paths

**New nginx** (`infra/nginx/default.conf`):

```text
ssl_certificate     /etc/letsencrypt/live/experiencebt.com.mx/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/experiencebt.com.mx/privkey.pem;
```

**New compose** mounts:

- `certbot_etc` → `/etc/letsencrypt`
- `certbot_var` → `/var/www/certbot`

**Risks:**

- Fresh named volumes are **empty**. Nginx will fail to start TLS or serve broken HTTPS.
- Legacy certs live in whatever volume/bind the **current** `nginx_registro_proxy` uses. They are **not** automatically copied into `certbot_etc`.
- `infra/docker/docker-compose.prod.yml` comments that the droplet may need **host bind mounts** (`/etc/letsencrypt`, `/var/www/certbot`) — those overrides are **commented out**, not active in root compose.
- ACME renewals: if certbot runs against the old volume/host path, the new nginx never sees renewals.

**Mitigations:**

1. Prefer bind-mounting the **same** host paths the live proxy already uses (enable the prod override comment block, or equivalent).
2. Or copy/reattach the existing Let’s Encrypt Docker volume as `external: true` with the correct name.
3. Test `nginx -t` / HTTPS handshake on alternate ports **before** taking over 443.
4. Confirm `/.well-known/acme-challenge/` still hits the same webroot used by renewals.

**Audit status:** OPEN — treat as deploy blocker until cert files are visible inside the new nginx container.

---

## 3. Port conflicts

| Port | Legacy | New |
|------|--------|-----|
| 80 | `nginx_registro_proxy` | `registro_nginx` |
| 443 | `nginx_registro_proxy` | `registro_nginx` |
| 5000 | Flask (internal) | unused |
| 3000 | — | Next (internal `expose` only in prod compose) |
| 4000 | — | Nest (internal `expose`) |
| 5432 | Postgres (internal) | Postgres (internal; published only in `docker-compose.dev.yml`) |
| 6379 | — | Redis (internal) |

**Risk:** `docker compose up` of the new stack on the droplet **fails** with “port already allocated”, or (worse) operators stop legacy nginx first and the site goes dark before the new stack is healthy.

**Mitigations:**

- Staging / alternate host ports first (`"8080:80"`, `"8443:443"`).
- Only one process may bind 80/443 at switchover.
- Do not publish Postgres/Redis on the public interface in production.

**Audit status:** BLOCKER for same-host simultaneous full stacks.

---

## 4. Flask container still running

Containers expected live today:

- `flask_registro_app`
- `nginx_registro_proxy`
- `postgres_registro_db`

**Risks if new stack is started without a controlled stop:**

- Nginx port clash (above).
- Two app generations accepting writes if somehow both reachable (split-brain registrations).
- Stopping only Flask but leaving old nginx pointing at `web:5000` → **502** for all users.
- Stopping old Postgres while new DB is empty → outage + confusion.
- Leaving Flask up “just in case” while new nginx owns the domain → Flask is unreachable but still consumes RAM/CPU and may confuse operators.

**Cutover order (conceptual — do not execute until audits PASS):**

1. Backup DB + note volume/cert names.
2. Bring new stack on alternate ports; migrate/import; smoke-test.
3. Stop **legacy nginx** (brief downtime window) **or** swap config in place.
4. Start/rebind **new nginx** on 80/443.
5. Keep `flask_registro_app` **stopped but not removed** for rollback soak.
6. Keep legacy Postgres volume untouched until soak ends.

**Audit status:** OPEN — operational discipline required.

---

## 5. Missing / incorrect Next proxy

Legacy nginx: **single upstream** — everything to Flask `:5000` (HTML + POST + static).

New `infra/nginx/default.conf`:

| Location | Upstream | Intent |
|----------|----------|--------|
| `/api/` | `api:4000` | Nest API |
| `^/registro_` | `api:4000` | Legacy POST aliases |
| `/confirmar`, `/escanear`, `/validar` | `api:4000` | Marked “API-side / legacy” |
| `/health`, `/docs` | `api:4000` | Nest |
| `/` | `web:3000` | Next.js |

**Risks (“missing NEXT proxy”):**

1. **Next pages shadowed by API locations.** App Router pages exist under `/confirmar/[token]`, `/confirmar_generico/[token]`, `/escanear`, `/validar`, `/validar/[uuid]`. Nginx sends `/confirmar`, `/escanear`, `/validar` to **Nest**, so users may get API JSON/HTML from Nest instead of the Next UI (or 404 from Nest). That is a **cutover functional failure**, not just cosmetics.
2. **`/confirmar_generico` is not listed** — it falls through to `/` → Next (good for the page), but any Nest-only confirm API under that path must be exposed under `/api/...` or it will never hit Nest.
3. **Production compose sets `NEXT_PUBLIC_API_URL: ""`.** Browser `getApiBase()` uses relative `/api` (OK via nginx). `next.config.js` rewrite fallback is `http://localhost:4000` when env is empty — **SSR inside `registro_web` cannot reach Nest at localhost**. Any server-side fetch depending on that rewrite breaks in the web container.
4. Legacy static `/css` and Flask-served HTML paths disappear unless Next implements equivalents; nginx no longer serves Flask static.

**Mitigations before deploy:**

- Decide explicitly: browser UI for confirm/scan/validate → **Next**; JSON/API → **`/api/...`**. Adjust nginx so page GETs hit `web_upstream` and only API methods/paths hit `api_upstream` (or move Nest confirm/scan under `/api` only and proxy pages to Next).
- Set an internal rewrite target for the web service (e.g. `http://api:4000`) if SSR rewrites are required — empty public URL is fine for the browser, not for in-container localhost.
- Re-check parity audit (`01-routes-parity`) against this conf before switch.

**Audit status:** FAIL / PARTIAL — proxy **to Next exists** for `/`, but critical UX routes are routed away from Next.

---

## 6. Worker service

New stack adds:

- `redis` (`registro_redis`, AOF volume `redis_data`)
- `worker` (`registro_worker`, same image as API, `node dist/worker.js`, shares `api_gafetes` / `api_uploads`)

Mail flow: Nest enqueues BullMQ job → worker + Redis → Brevo (`API_KEYY`) + badge PDF.

**Risks:**

- Deploying only `api` + `web` + `nginx` (forgetting worker/redis) → registrations may succeed but **confirmation emails / gafetes never send**.
- Worker depends on `api` `service_started` but does not wait for migrations; empty/wrong `DATABASE_URL` → silent job failures.
- Shared volumes: if worker and API mount diverge, PDFs generated in one place are missing in the other.
- No legacy equivalent process — operators must learn `docker compose logs worker`.
- Redis data loss is less critical than Postgres but loses the job queue (pending mails).

**Mitigations:**

- Cutover smoke-test must include: enqueue mail, see worker log `completed`, receive email (or documented dry-run if key absent).
- Health: ensure Redis ping + worker process up before DNS/nginx switch.
- Never scale `worker` to 0 in prod compose.

**Audit status:** OPEN — required service; treat as prod dependency equal to API.

---

## 7. Rollback plan

**Goal:** Restore `https://experiencebt.com.mx` to Flask within minutes if Nest/Next fails.

### Preconditions (must exist **before** switch)

1. Off-box `pg_dump` of live DB.
2. Written record of: compose project name, `docker volume ls` (postgres + certbot), container names, nginx conf path under `/opt/sistema-registro-eventos/nginx/`.
3. Legacy images/containers **not deleted**.
4. New stack validated on alternate ports.

### Rollback steps (conceptual)

1. Stop or unpublish **new** nginx (`registro_nginx`) from 80/443 (or `docker compose stop nginx`).
2. Start legacy stack from `/opt/sistema-registro-eventos`:  
   `docker compose up -d` (expect `nginx_registro_proxy` + `flask_registro_app` + `postgres_registro_db`).
3. Confirm HTTPS and a known registration URL (`/`, `/empresarios`, `/escanear`).
4. If the new stack wrote to a **shared** Postgres volume and corrupted schema: **stop both apps**, restore dump into the legacy volume, then start Flask only.
5. Leave the new stack on alternate ports for debugging; do not `down -v`.

### What rollback does **not** fix automatically

- Emails already sent by the new worker.
- Badges written only into new volumes `api_gafetes` / `api_uploads`.
- DNS TTLs (if DNS was changed; prefer nginx swap on same host to avoid DNS lag).

**Audit status:** Documented here; execute only after backups verified.

---

## Additional notes (non-blocking but relevant)

- Networks differ (`registro-network` vs `registro-net`) — containers from old and new stacks **cannot** talk unless joined deliberately. Do not assume Flask can use the new Redis/DB by hostname.
- Fixed `container_name`s differ → no name collision, but **port** collision remains.
- Default `POSTGRES_PASSWORD=diego` in new compose matches legacy continuity for local/dev; production `.env` must set real secrets (never commit).
- Host firewall previously noted Docker API ports 2375/2376 open — out of cutover scope but still a production risk.
- Gafetes in legacy often lived **inside** the Flask container filesystem (no volume) — already fragile; new stack correctly uses named volumes — copy any needed PDFs before discarding the old container.

---

## Gate checklist (all must be true before production switch)

- [ ] Other audits PASS (routes, data import, API, web UX, secrets).
- [ ] DB dump stored off-box; restore tested once.
- [ ] Live `postgres_*` and cert volume/bind paths recorded; new compose volume strategy chosen.
- [ ] New stack healthy on **non-80/443** ports (or staging).
- [ ] Nginx path map: Next owns page GETs; Nest owns `/api` (+ intentional legacy POST prefixes only).
- [ ] Worker + Redis processing a test mail job.
- [ ] Rollback drill understood (who runs which `docker compose` in which directory).
- [ ] **Explicit go-ahead** after the above.

Until then: **DO NOT DEPLOY.**

---

## Verdict

| Item | Result |
|------|--------|
| Infra files present in repo | PASS (compose + nginx + Dockerfiles) |
| Safe to replace live stack today | **FAIL** |
| Volume / cert / port / Flask coexistence | **FAIL** without a rehearsed plan |
| Next vs API proxy split | **FAIL / PARTIAL** — `/` → Next OK; confirm/scan/validate GETs likely wrong |
| Worker dependency acknowledged | PASS (documented); runtime must be verified at cutover |
| Rollback | PASS as written procedure; blocked until backup exists |

**Final:** DO NOT DEPLOY until other audits PASS and the CRITICAL/HIGH items above have an owner and a rehearsal on alternate ports.
