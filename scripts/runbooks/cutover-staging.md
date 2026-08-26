# Cutover staging — DigitalOcean droplet

**Purpose:** Rehearse Nest/Next beside live Flask **without** taking production traffic.  
**Live Flask compose:** `/opt/sistema-registro-eventos`  
**Public site today:** `nginx_registro_proxy` owns **80/443** → `flask_registro_app:5000` → `postgres_registro_db`  
**Do not SSH-deploy from CI/agent.** Operators run these steps manually on the droplet after audits PASS.

---

## Hard rules

1. **Never** `docker compose down -v` (or `docker volume rm`) on either stack.
2. Leave Flask on **80/443** for the entire staging window.
3. Bring the new stack up on **alternate ports only** (`8080`/`8443`).
4. Do **not** delete containers, images, or volumes until a post-cutover soak ends (separate production switch, not this runbook).
5. Prefer a **new** Postgres volume for Nest; do not attach the live Flask volume to Nest until you have an explicit migrate/import plan.

---

## 0. Inventory (readonly — do first)

SSH in as the deploy user, then record everything.

```bash
# Working directory of live stack
cd /opt/sistema-registro-eventos
pwd
ls -la

# Compose project name (usually directory name)
docker compose ls
docker compose ps

# Expected live containers
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}' \
  | egrep 'NAME|flask_registro_app|nginx_registro_proxy|postgres_registro_db' || true

# Exact volume names (project-prefixed)
docker volume ls
docker volume ls | grep -E 'postgres|certbot|letsencrypt|registro' || true

# Networks
docker network ls | grep -E 'registro|NAME'
```

**Write down (ticket / ops notes):**

| Item | Example / blank |
|------|-----------------|
| Compose project dir | `/opt/sistema-registro-eventos` |
| Project name | `sistema-registro-eventos` |
| Postgres volume (full name) | e.g. `sistema-registro-eventos_postgres_data` |
| Cert / LE volume or host path | |
| Containers | `flask_registro_app`, `nginx_registro_proxy`, `postgres_registro_db` |
| DB name / user | `bd_pruebas` / `postgres` |

Confirm Flask still serves production:

```bash
curl -sI https://experiencebt.com.mx/ | head -n 20
curl -sI http://127.0.0.1/ | head -n 10
```

---

## 1. Backup database (`pg_dump`)

Dump **from the live Flask Postgres container**. Store the file **off-box** (or at least outside `/opt/sistema-registro-eventos` and outside any Compose volume path).

```bash
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_DIR=/root/backups/registro
mkdir -p "$BACKUP_DIR"

# Custom format (recommended for pg_restore)
docker exec postgres_registro_db \
  pg_dump -U postgres -d bd_pruebas -Fc \
  > "$BACKUP_DIR/bd_pruebas_pre_staging_${STAMP}.dump"

# Optional plain SQL as a second copy
docker exec postgres_registro_db \
  pg_dump -U postgres -d bd_pruebas \
  > "$BACKUP_DIR/bd_pruebas_pre_staging_${STAMP}.sql"

ls -lh "$BACKUP_DIR"/bd_pruebas_pre_staging_${STAMP}.*
sha256sum "$BACKUP_DIR"/bd_pruebas_pre_staging_${STAMP}.* > "$BACKUP_DIR/bd_pruebas_pre_staging_${STAMP}.sha256"
```

Copy off the droplet (from your laptop / jump host — **not** an automated agent deploy):

```bash
# Example from operator workstation:
# scp root@<droplet-ip>:/root/backups/registro/bd_pruebas_pre_staging_*.dump ./
# scp root@<droplet-ip>:/root/backups/registro/bd_pruebas_pre_staging_*.sha256 ./
```

**Gate:** Do not continue until the dump exists, checksum is saved, and a copy is off-box.

### Optional restore drill (staging DB only)

Use a **temporary** container or the new stack’s empty DB later — never restore over the live Flask volume during staging.

```bash
# Verify dump is readable
pg_restore -l "$BACKUP_DIR"/bd_pruebas_pre_staging_*.dump | head
# (or: docker run --rm -v "$BACKUP_DIR":/b postgres:16-alpine pg_restore -l /b/<file>.dump | head)
```

---

## 2. Volume check before any new Compose project

```bash
docker volume ls | tee /root/backups/registro/volumes_pre_staging_${STAMP}.txt
```

Confirm the live data volume is still listed after every later step.  
**Never** run:

```bash
# FORBIDDEN
docker compose down -v
docker volume rm <anything-postgres>
```

---

## 3. Place the new monorepo (manual clone — no CI SSH deploy)

Pick a path that does **not** replace `/opt/sistema-registro-eventos`:

```bash
# Example
NEW_ROOT=/opt/registro-eventos-app
# git clone <repo-url> "$NEW_ROOT"   # operator only; or rsync a release tarball
cd "$NEW_ROOT"
```

Use a distinct Compose project name so volumes do not collide with Flask:

```bash
export COMPOSE_PROJECT_NAME=registro-eventos-app
```

(Or always pass `-p registro-eventos-app`.)

---

## 4. Env for staging

```bash
cd /opt/registro-eventos-app   # or your NEW_ROOT
cp .env.example .env
# Edit .env — copy secrets from secure store / legacy backend/.env manually
```

Minimum for Docker staging:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<strong-staging-password>
POSTGRES_DB=bd_pruebas
DATABASE_URL=postgresql://postgres:<strong-staging-password>@db:5432/bd_pruebas
REDIS_URL=redis://redis:6379
SECRET_KEY=<long-random-secret>
WEB_ORIGIN=https://experiencebt.com.mx
PUBLIC_APP_URL=https://experiencebt.com.mx
NEXT_PUBLIC_API_URL=
API_KEYY=<brevo-or-empty-for-log-only>
BREVO_SENDER_EMAIL=myticket@experiencebt.com.mx
BREVO_SENDER_NAME=Registro Eventos
```

Notes:

- `DATABASE_URL` host must be Compose service `db`, not `localhost`.
- Leave `NEXT_PUBLIC_API_URL` empty so the browser uses relative `/api` through nginx.
- Prefer a **new** password for the staging DB; do not point Nest at the live Flask volume.

---

## 5. Alternate ports (keep Flask on 80/443)

Root `docker-compose.yml` publishes nginx as `"80:80"` / `"443:443"`. For staging on the **same droplet**, override ports so Flask keeps production.

Create `/opt/registro-eventos-app/docker-compose.staging-ports.yml` (operator-local file; do not commit secrets):

```yaml
services:
  nginx:
    ports:
      - "8080:80"
      - "8443:443"
```

Optional: bind-mount existing Let’s Encrypt paths if host certs already exist (see comments in `infra/docker/docker-compose.prod.yml`):

```yaml
services:
  nginx:
    ports:
      - "8080:80"
      - "8443:443"
    volumes:
      - ./infra/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
      - /etc/letsencrypt:/etc/letsencrypt:ro
      - /var/www/certbot:/var/www/certbot:ro
```

If named volumes `certbot_etc` / `certbot_var` are empty, HTTPS on `8443` will fail until you bind-mount or copy live certs. HTTP on `8080` is enough for many smoke tests.

---

## 6. Bring up Nest/Next on alternate ports

```bash
cd /opt/registro-eventos-app
export COMPOSE_PROJECT_NAME=registro-eventos-app

docker compose \
  -p registro-eventos-app \
  -f docker-compose.yml \
  -f infra/docker/docker-compose.prod.yml \
  -f docker-compose.staging-ports.yml \
  up -d --build
```

Verify **Flask still owns 80/443** and new nginx is on 8080/8443:

```bash
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'

# Live (must still show 0.0.0.0:80->80 and 0.0.0.0:443->443 on nginx_registro_proxy)
docker port nginx_registro_proxy

# Staging
docker port registro_nginx
```

Confirm no accidental `down -v` and both Postgres volumes remain:

```bash
docker volume ls | grep postgres
```

---

## 7. Migrate + optional legacy import (staging DB only)

```bash
docker compose -p registro-eventos-app exec api npx prisma migrate deploy

# Dry-run first (from api container or host with DATABASE_URL pointing at staging db)
docker compose -p registro-eventos-app exec api \
  npx ts-node --transpile-only prisma/import-legacy.ts --dry-run
# Or, if package script is available in the image/worktree:
# docker compose -p registro-eventos-app exec api npm run prisma:import-legacy -- --dry-run
```

Import only after dry-run counts look right (see `scripts/migrate-legacy-note.md`). Import may require a one-off copy of legacy tables into the **new** DB (restore dump into staging `registro_db`, then import) — do **not** attach the live volume.

**Zero data-loss procedure (dump → staging restore → import → verify):** see `scripts/runbooks/migrate-live-data.md` and `scripts/sql/verify-legacy-cutover.sql`.

Example: restore dump into **staging** Postgres only:

```bash
# Copy dump into the new db container and restore (DESTROYS staging DB contents only)
docker cp /root/backups/registro/bd_pruebas_pre_staging_XXXX.dump registro_db:/tmp/backup.dump
docker exec -u postgres registro_db \
  pg_restore -U postgres -d bd_pruebas --clean --if-exists /tmp/backup.dump
# Then run prisma migrate deploy + import-legacy as documented
```

---

## 8. Smoke tests (staging URLs)

```bash
# Health via staging nginx → Nest
curl -sS http://127.0.0.1:8080/health

# Next home via staging nginx
curl -sI http://127.0.0.1:8080/ | head -n 20

# UI routes must be Next HTML (not Nest JSON)
curl -sI http://127.0.0.1:8080/escanear | head -n 20
curl -sI http://127.0.0.1:8080/empresarios | head -n 20

# Production must still be Flask
curl -sI https://experiencebt.com.mx/ | head -n 20
```

Checklist:

- [ ] `registro_api`, `registro_web`, `registro_worker`, `registro_redis`, `registro_db`, `registro_nginx` healthy
- [ ] Worker processes a test mail job (or logs dry-run if `API_KEYY` empty)
- [ ] One registration + confirm path on `:8080` / `:8443`
- [ ] Scan path: page on Next, `POST /api/scan` to Nest
- [ ] Flask production URLs unchanged
- [ ] `docker volume ls` still shows the original Flask `*_postgres_data`

---

## 9. Leave staging running (or stop without deleting volumes)

To free RAM but keep volumes/images for later:

```bash
cd /opt/registro-eventos-app
docker compose -p registro-eventos-app stop
# OR stop only nginx if you want API/DB retained:
# docker compose -p registro-eventos-app stop nginx
```

Safe teardown of **containers only** (volumes kept):

```bash
docker compose -p registro-eventos-app down
# NEVER: docker compose -p registro-eventos-app down -v
```

Flask stack must remain up:

```bash
cd /opt/sistema-registro-eventos
docker compose ps
# Expect nginx_registro_proxy, flask_registro_app, postgres_registro_db
```

---

## 10. What this runbook does **not** do

- No DNS change.
- No swap of 80/443 to Nest.
- No `docker compose down -v`.
- No deletion of `/opt/sistema-registro-eventos` or Flask containers.
- No automated SSH deploy from agents/CI.

Production traffic switch is a **separate** change window. If Nest was ever put on 80/443 and fails, use `scripts/runbooks/rollback.md`.
