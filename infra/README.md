# Docker / Nginx

Production stack for experiencebt.com.mx.

## Layout

| Path | Role |
|------|------|
| `docker-compose.yml` (repo root) | db, redis, api, worker, web, nginx |
| `infra/docker/Dockerfile.api` | Nest API + BullMQ worker image |
| `infra/docker/Dockerfile.web` | Next.js image |
| `infra/docker/docker-compose.prod.yml` | Logging / optional prod overrides |
| `infra/nginx/default.conf` | TLS + reverse proxy |

## Env (Docker)

Copy `.env.example` → `.env` and set at least:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=change-me
POSTGRES_DB=bd_pruebas
DATABASE_URL=postgresql://postgres:change-me@db:5432/bd_pruebas
REDIS_URL=redis://redis:6379
SECRET_KEY=change-me-in-production
WEB_ORIGIN=https://experiencebt.com.mx
PUBLIC_APP_URL=https://experiencebt.com.mx
NEXT_PUBLIC_API_URL=
```

`DATABASE_URL` must use host `db` (Compose service name), not `localhost`.
Leave `NEXT_PUBLIC_API_URL` empty so the browser calls relative `/api` through Nginx.

## Bring up

```bash
docker compose up -d --build
# or with prod logging overrides:
docker compose -f docker-compose.yml -f infra/docker/docker-compose.prod.yml up -d --build
```

Migrate once API is up:

```bash
docker compose exec api npx prisma migrate deploy
```

## TLS / Certbot

Nginx mounts named volumes `certbot_etc` → `/etc/letsencrypt` and `certbot_var` → `/var/www/certbot` (same pattern as the current droplet). Cert paths in conf:

`/etc/letsencrypt/live/experiencebt.com.mx/{fullchain,privkey}.pem`

HTTP serves `/.well-known/acme-challenge/` then redirects to HTTPS.

## Proxy map

| Location | Upstream |
|----------|----------|
| `/api/`, `/registro_*`, `/confirmar`, `/escanear`, `/validar`, `/health`, `/docs` | `api:4000` |
| `/` | `web:3000` |
