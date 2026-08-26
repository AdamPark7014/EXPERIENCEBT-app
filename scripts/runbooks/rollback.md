# Rollback to Flask — DigitalOcean droplet

**Purpose:** Restore public traffic to the live Flask stack at `/opt/sistema-registro-eventos` if Nest/Next fails after a port/nginx switch.  
**Target recovery:** `https://experiencebt.com.mx` → `nginx_registro_proxy` → `flask_registro_app` → `postgres_registro_db`.  
**Do not SSH-deploy from CI/agent.** Operators run these steps on the droplet.

---

## Hard rules

1. **Never** `docker compose down -v` on Flask **or** Nest/Next.
2. **Never** `docker volume rm` on any `*postgres*` volume during rollback.
3. Prefer **nginx/port swap** over DNS changes (no TTL wait).
4. Keep Nest/Next containers **stopped or on alternate ports** for debugging; do not delete them during the incident.
5. Restore a `pg_dump` **only** if the shared/live Postgres schema was corrupted by Nest — and only after both app stacks that write to that DB are stopped.

---

## Preconditions (must already exist)

From `scripts/runbooks/cutover-staging.md` / cutover checklist:

- [ ] Off-box `pg_dump` of `bd_pruebas` (custom `-Fc` preferred) + checksum
- [ ] Recorded `docker volume ls` (exact Flask Postgres volume name)
- [ ] Flask images/containers **not** removed
- [ ] Compose project still at `/opt/sistema-registro-eventos`
- [ ] Known Nest project path / name (e.g. `/opt/registro-eventos-app`, `-p registro-eventos-app`)

If any of the above is missing, **stop** and escalate before destructive restore attempts.

---

## 0. Confirm incident state (60 seconds)

```bash
date -u
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

# Who owns 80/443?
ss -lntp | egrep ':80|:443' || netstat -lntp | egrep ':80|:443' || true

docker volume ls | grep -E 'postgres|NAME'
```

Identify:

| Stack | Containers | Compose dir |
|-------|------------|-------------|
| Flask (rollback target) | `nginx_registro_proxy`, `flask_registro_app`, `postgres_registro_db` | `/opt/sistema-registro-eventos` |
| Nest/Next (failing) | `registro_nginx`, `registro_api`, `registro_web`, `registro_worker`, `registro_db`, `registro_redis` | e.g. `/opt/registro-eventos-app` |

---

## 1. Free ports 80/443 from Nest nginx

Stop **only** the new proxy (or the whole Nest stack) so ports are free. Do **not** use `-v`.

```bash
cd /opt/registro-eventos-app   # adjust if different
export COMPOSE_PROJECT_NAME=registro-eventos-app

# Preferred: stop nginx only (fastest free of 80/443)
docker compose -p registro-eventos-app stop nginx

# If ports still held, stop the whole Nest stack (volumes kept)
docker compose -p registro-eventos-app stop

# If a full down is needed for stuck containers — STILL NO -v
# docker compose -p registro-eventos-app down
```

Verify Nest no longer binds 80/443:

```bash
docker ps --format 'table {{.Names}}\t{{.Ports}}' | grep registro_nginx || echo "registro_nginx not publishing"
ss -lntp | egrep ':80|:443' || true
```

Optional: move Nest back to staging ports later (`8080`/`8443`) using `docker-compose.staging-ports.yml` from the staging runbook — do that **after** Flask is healthy.

---

## 2. Bring Flask containers back up

```bash
cd /opt/sistema-registro-eventos

docker compose ps
docker compose up -d

# Expect these names up:
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' \
  | egrep 'NAME|flask_registro_app|nginx_registro_proxy|postgres_registro_db'
```

Confirm port ownership:

```bash
docker port nginx_registro_proxy
# Expect 0.0.0.0:80->80/tcp and 0.0.0.0:443->443/tcp (or :::80 / :::443)
```

**Do not** run `docker compose down -v` here.

---

## 3. Verify production URLs

```bash
curl -sI https://experiencebt.com.mx/ | head -n 20
curl -sI https://experiencebt.com.mx/empresarios | head -n 15
curl -sI https://experiencebt.com.mx/escanear | head -n 15

# From the host, hit local nginx too
curl -sI http://127.0.0.1/ | head -n 10
curl -sI https://127.0.0.1/ -k | head -n 10
```

Pass criteria:

- [ ] HTTPS responds (valid cert if LE mounts still intact)
- [ ] Home / empresarios / escanear load Flask UI (not Nest JSON / Next)
- [ ] `postgres_registro_db` healthy
- [ ] Flask volume still present in `docker volume ls`

```bash
docker volume ls | tee /root/backups/registro/volumes_post_rollback_$(date -u +%Y%m%dT%H%M%SZ).txt
```

---

## 4. Database restore (only if schema/data was corrupted)

Skip this section if Flask starts cleanly and registrations look intact.

Use when Nest wrote into the **same** Postgres volume Flask uses, or migrations left the DB unusable for Flask.

### 4a. Stop writers

```bash
cd /opt/sistema-registro-eventos
docker compose stop nginx web || docker compose stop nginx_registro_proxy flask_registro_app || true
# Prefer stopping by service name from compose file; if services are named differently:
docker stop nginx_registro_proxy flask_registro_app

# Ensure Nest API/worker are not writing either
docker stop registro_api registro_worker 2>/dev/null || true
cd /opt/registro-eventos-app
docker compose -p registro-eventos-app stop api worker web nginx 2>/dev/null || true
```

Leave `postgres_registro_db` running for restore.

### 4b. Restore from pre-cutover dump

```bash
BACKUP=/root/backups/registro/bd_pruebas_pre_staging_XXXX.dump   # set real filename
sha256sum -c /root/backups/registro/bd_pruebas_pre_staging_XXXX.sha256   # if you saved one

docker cp "$BACKUP" postgres_registro_db:/tmp/restore.dump

# WARNING: replaces objects in bd_pruebas inside the LIVE Flask volume
docker exec -u postgres postgres_registro_db \
  pg_restore -U postgres -d bd_pruebas --clean --if-exists /tmp/restore.dump
```

If `pg_restore` errors on non-fatal notices, inspect carefully; re-run only with a known-good dump.

### 4c. Start Flask only

```bash
cd /opt/sistema-registro-eventos
docker start postgres_registro_db 2>/dev/null || true
docker compose up -d
# or:
docker start flask_registro_app nginx_registro_proxy

curl -sI https://experiencebt.com.mx/ | head -n 20
```

---

## 5. After rollback — Nest stack disposition

Keep Nest available for debug on **alternate ports**, or leave it stopped:

```bash
# Option A — leave stopped (safest during soak)
cd /opt/registro-eventos-app
docker compose -p registro-eventos-app stop

# Option B — staging ports only (must NOT bind 80/443)
# Ensure docker-compose.staging-ports.yml maps 8080/8443, then:
# docker compose -p registro-eventos-app \
#   -f docker-compose.yml \
#   -f infra/docker/docker-compose.prod.yml \
#   -f docker-compose.staging-ports.yml \
#   up -d
```

**Forbidden until leadership signs off days later:**

```bash
# FORBIDDEN
docker compose -p registro-eventos-app down -v
docker compose -f /opt/sistema-registro-eventos/docker-compose.yml down -v
docker volume rm sistema-registro-eventos_postgres_data
docker rm -f postgres_registro_db
```

---

## 6. What rollback does **not** undo

- Confirmation emails already sent by Nest worker / Brevo
- PDFs written only under Nest volumes (`api_gafetes`, `api_uploads`)
- DNS changes (if any were made — revert DNS separately and wait for TTL)
- Operator mistakes that already ran `down -v` (restore from off-box dump + recreate volume, then Flask `up -d`)

---

## Quick card (print / pin)

```text
1. docker compose -p registro-eventos-app stop nginx     # free 80/443; NO -v
2. cd /opt/sistema-registro-eventos && docker compose up -d
3. curl -sI https://experiencebt.com.mx/
4. If DB broken: stop apps → pg_restore into postgres_registro_db → start Flask
5. Never: docker compose down -v
```

Related: `scripts/runbooks/cutover-staging.md`, `scripts/cutover-checklist.md`, `scripts/audits/06-infra-cutover.md`.
