# ExperienceBT App

**Fusión en curso.** La plataforma (boletera) es PUMPKIN: **pnpm** en la raíz, no npm workspaces. El registro/gafetes vive en `apps/registro-*`. Ver `docs/FUSION.md`. No uses `npm run … --workspace=apps/api` para el motor de tickets.

Monorepo: Next.js (web) + NestJS (API + mail worker) + Prisma + PostgreSQL + Redis/BullMQ.

## Architecture

```
Browser
  │
  ├─ Next.js (apps/web) ………… registration wizards, confirm, scan UI
  │
  └─ NestJS API (apps/api) …… REST + Prisma
        │
        ├─ PostgreSQL ………… registrations, tokens, scan state
        ├─ Redis + BullMQ …… async Brevo email jobs (worker process)
        └─ Brevo ……………… transactional mail (API_KEYY)
```

| Path | Role |
|------|------|
| `apps/web` | Next.js 14 + TypeScript + Sass |
| `apps/api` | NestJS API + BullMQ mail worker |
| `packages/shared` | Shared types and form option lists |
| `infra/` | Nginx reverse proxy + Docker images |
| `docker-compose.yml` | Full stack: db, redis, api, worker, web, nginx |

### Request flow (production)

Nginx terminates TLS and routes:

- `/api/*`, legacy-compatible registration/confirm/scan/validate paths → `api:4000`
- `/` → `web:3000`

## Local development

Requirements: Node.js ≥ 20, PostgreSQL, Redis.

```bash
cp .env.example .env
# Edit .env — set DATABASE_URL, REDIS_URL, SECRET_KEY; leave API_KEYY empty to skip real mail

npm install
npm run build --workspace=@registro/shared   # package exports resolve from dist/
npm run prisma:generate
npm run prisma:migrate

# Three processes (separate terminals):
npm run dev:api      # Nest on :4000
npm run dev:web      # Next on :3000
npm run dev:worker   # BullMQ mail worker
```

Optional: seed data with the API workspace Prisma seed if configured.

See `.env.example` for every required key (`DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`, `API_KEYY`, `BREVO_*`, `PUBLIC_APP_URL`, `WEB_ORIGIN`, `NEXT_PUBLIC_API_URL`, `POSTGRES_*`, optional `SCAN_API_KEY` / `WORKER_READY_FILE`).

## Docker Compose

Bring up the full stack (build + start):

```bash
cp .env.example .env
# For Compose: set POSTGRES_* and point DATABASE_URL at host "db"
# REDIS_URL=redis://redis:6379
# Leave NEXT_PUBLIC_API_URL empty so the browser uses Nginx /api

docker compose up -d --build
# Optional prod logging:
# docker compose -f docker-compose.yml -f infra/docker/docker-compose.prod.yml up -d --build

docker compose exec api npx prisma migrate deploy
```

Details: `infra/README.md`.

## Production (live)

Public site: `https://experiencebt.com.mx` — Nest/Next via `docker-compose.prod-live.yml` + `.env.prod` on the droplet (`/opt/registro-eventos-app`).

```bash
cd /opt/registro-eventos-app
docker compose -f docker-compose.prod-live.yml --env-file .env.prod up -d --build
```

TLS uses external volumes `sistema-registro-eventos_certbot_etc` / `_certbot_var` plus `/var/www/certbot`. App data lives in `registro_staging_pg` (and related Nest volumes).

## Staging (alternate ports)

Use `docker-compose.staging.yml` on **8080** for rehearsal beside another stack. Not used for the live domain after cutover.

```bash
cp .env.example .env.staging
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
```

Runbooks: `scripts/runbooks/cutover-staging.md`, `scripts/runbooks/rollback.md`, `scripts/cutover-checklist.md`.

## Data migration (legacy → Prisma)

Import copies legacy Flask tables into `registrations` (see `scripts/runbooks/migrate-live-data.md`). Historical PDFs/backups live under `/root/backups/registro/` on the host — not in this repo.

```bash
npm run prisma:import-legacy -- --dry-run
npm run prisma:import-legacy
```

## Legacy Flask tree

Removed from the monorepo (`backend/`, `frontend/`, `css/`, …). Do not re-add (see `.gitignore`). Server Flask app directory was archived then deleted after Nest owned 80/443; tarballs remain in `/root/backups/registro/`.

## Ops

### Scan API key (optional)

Set `SCAN_API_KEY` in the API `.env` (and Compose) to require header `x-scan-key` on every ScanController route (`POST|GET /api/scan`, `/escanear`, `/validar`, …). Leave it empty for open scan — then restrict by network (VPN / firewall / nginx allowlist).

```bash
# Example authenticated scan
curl -X POST https://example.com/api/scan \
  -H 'Content-Type: application/json' \
  -H "x-scan-key: $SCAN_API_KEY" \
  -d '{"code":"<uuid-or-legacy-id>"}'
```

When the key is enabled, any client that posts scans (staff UI, Zebra, scripts) must send the same header. The browser scanner does not embed this key by default — prefer network restriction, or inject the header at the reverse proxy for trusted scanner paths.

### Scan rate limits

Scan **POST** endpoints (`/api/scan`, `/escanear`, `/validar`) are throttled to **60 requests/minute** per client (Nest `@nestjs/throttler`). Global API default remains 100/min; registration POSTs are 10/min.
