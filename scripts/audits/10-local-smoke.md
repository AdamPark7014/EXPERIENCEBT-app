# 10 — Local smoke (Compose db/redis + migrate + API)

**Date:** 2026-07-30  
**Workspace:** `C:/dev/Registro-eventos-app`  
**Target host (explicit ban):** `147.182.128.128` — **not touched**  
**Mode:** local smoke only — **no prod deploy**

---

## Overall verdict: **PARTIAL**

Local data plane smoke works with alternate host ports and a host-started API. The **prescribed** Compose command fails on this machine, and the **Docker API image default CMD** does not boot.

| Step | Verdict | Notes |
|------|---------|-------|
| `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis` | **FAIL** | Host `5432` and `6379` already allocated (`nexara-db-dev`, `boletera-redis`) |
| db + redis healthy (smoke ports) | **PASS** | `5435→5432`, `6381→6379` via `docker-compose.smoke.yml` |
| `prisma migrate deploy` | **PASS** | Both migrations applied on `localhost:5435` |
| `docker compose … up api` (default image CMD) | **FAIL** | `Cannot find module '/app/apps/api/dist/main.js'` (Nest emit under `dist/apps/api/src/`) |
| Host API brief + `GET /health` | **PASS** | `{"ok":true,"db":true,"redis":true}` |

---

## Environment

- Docker Desktop was stopped at start; started for this smoke.
- Existing host listeners (left alone): `5432` nexara-db-dev, `6379` boletera-redis, plus other unrelated stacks.
- Compose defaults: `POSTGRES_PASSWORD=diego`, DB `bd_pruebas`.
- `DATABASE_URL` for host tools: `postgresql://postgres:diego@localhost:5435/bd_pruebas`
- Container-side DB URL (when used): `postgresql://postgres:diego@db:5432/bd_pruebas`
- Redis host mapping for smoke: `redis://localhost:6381`

---

## Commands and outcomes

### 1) Prescribed Compose (FAIL)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis
```

**Result:** containers created, then bind failed:

`Bind for 0.0.0.0:6379 failed: port is already allocated`

(Same class of failure for `5432` when `.dev.yml` ports are applied.)

### 2) Smoke port override (PASS — deps)

Because Compose **merges** port lists from multiple override files, combining `.dev.yml` + a remapped file still tries to bind `5432`/`6379`. Workaround used:

```bash
docker compose -f docker-compose.yml -f docker-compose.smoke.yml up -d db redis
```

`docker-compose.smoke.yml` maps `5435:5432` and `6381:6379` only (no `.dev.yml`).

**Health:** `registro_db` healthy, `registro_redis` healthy.

### 3) Prisma migrate deploy (PASS)

```bash
DATABASE_URL=postgresql://postgres:diego@localhost:5435/bd_pruebas npm run prisma:deploy --workspace=apps/api
```

Applied:

- `20260731000000_init`
- `20260731010000_legacy_numeric_id`

Re-check: `No pending migrations` / schema up to date.

### 4) Docker API (FAIL)

```bash
docker compose -f docker-compose.yml -f docker-compose.smoke.yml up -d --build --no-deps api
```

Image **builds**, but container crash-loops:

`Error: Cannot find module '/app/apps/api/dist/main.js'`

In-image layout observed: `dist/apps/api/src/main.js` (and shared path emit). Overriding entrypoint to that path then failed on `@registro/shared` resolving to TypeScript source inside the image (pre-`files`/`dist` export alignment during earlier attempt).

**Blocker for “compose up api” smoke:** Dockerfile `CMD ["node", "dist/main.js"]` does not match Nest monorepo emit path in the image build.

### 5) Host API brief (PASS)

```bash
DATABASE_URL=postgresql://postgres:diego@localhost:5435/bd_pruebas
REDIS_URL=redis://localhost:6381
SECRET_KEY=dev-secret-change-me
PORT=4000
node apps/api/dist/main.js
```

```http
GET http://127.0.0.1:4000/health
→ 200 {"ok":true,"db":true,"redis":true}
```

API process stopped after the check. `registro_db` / `registro_redis` left running locally for follow-up.

---

## Blockers / follow-ups (local only)

1. **Host port collision** — prescribed `.dev.yml` ports `5432`/`6379` are not free on this workstation; document alternate ports or free them before “default” local Compose.
2. **API Docker entrypoint** — align Nest `outDir` / Dockerfile `CMD` (and worker command) so `dist/main.js` / `dist/worker.js` exist at the expected paths in the image.
3. **Do not** combine `.dev.yml` with a second file that only *adds* remapped ports — Compose appends port bindings.

---

## Explicit non-actions

- No SSH / deploy / compose against `147.182.128.128`
- No production cutover
- No `down -v` on any shared volume
