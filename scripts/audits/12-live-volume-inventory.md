# Audit 12 — Live Docker volume inventory (cutover planning)

**Status:** READONLY SSH COMPLETE  
**Date:** 2026-07-30  
**Host:** `root@147.182.128.128`  
**Method:** SSH over Paramiko (password auth). **No mutations** — no restarts, no deploys, no `compose up/down`, no volume create/rm.  
**Action taken on server:** inspect-only (`docker volume ls`, `docker ps`, `docker inspect`, `df -h`, `ls`).

---

## SSH result

**CONNECTED** successfully. Inventory below is from live production at capture time.

---

## Compose project name (exact)

| Field | Value |
|-------|--------|
| **Compose project** | `sistema-registro-eventos` |
| Working dir | `/opt/sistema-registro-eventos` |
| Config file | `/opt/sistema-registro-eventos/docker-compose.yml` |
| Compose version (label) | `5.3.1` |

Confirmed on containers:

| Container | Service label | Project |
|-----------|---------------|---------|
| `nginx_registro_proxy` | `nginx` | `sistema-registro-eventos` |
| `flask_registro_app` | `web` | `sistema-registro-eventos` |
| `postgres_registro_db` | `db` | `sistema-registro-eventos` |

**Cutover implication:** Docker named volumes are prefixed with this project name. A new stack started under a different `-p` / directory name will create **new empty** volumes unless `external: true` + exact `name:` is set.

---

## Exact volume names (`docker volume ls`)

| DRIVER | VOLUME NAME (exact) | Compose short name | Purpose |
|--------|---------------------|--------------------|---------|
| local | **`sistema-registro-eventos_certbot_etc`** | `certbot_etc` | Let’s Encrypt certs (`/etc/letsencrypt`) |
| local | **`sistema-registro-eventos_certbot_var`** | `certbot_var` | Certbot work dir (`/var/lib/letsencrypt`) |
| local | **`sistema-registro-eventos_postgres_data`** | `postgres_data` | Postgres 16 data (`/var/lib/postgresql/data`) |

No other Docker volumes exist on the host.

### Volume inspect summary

| Exact name | Mountpoint on host | Created |
|------------|--------------------|---------|
| `sistema-registro-eventos_certbot_etc` | `/var/lib/docker/volumes/sistema-registro-eventos_certbot_etc/_data` | 2026-07-28T05:22:07Z |
| `sistema-registro-eventos_certbot_var` | `/var/lib/docker/volumes/sistema-registro-eventos_certbot_var/_data` | 2026-07-28T05:22:07Z |
| `sistema-registro-eventos_postgres_data` | `/var/lib/docker/volumes/sistema-registro-eventos_postgres_data/_data` | 2026-07-28T05:22:07Z |

All three are `Driver=local`, project label `sistema-registro-eventos`.

---

## `docker ps` (running)

| CONTAINER ID | NAMES | IMAGE | STATUS | PORTS |
|--------------|-------|-------|--------|-------|
| afdf0cef323b | `flask_registro_app` | `sistema-registro-eventos-web` | Up 28 hours | `5000/tcp` (internal) |
| 101e06e971f6 | `nginx_registro_proxy` | `nginx:alpine` | Up 32 hours | `0.0.0.0:80->80`, `0.0.0.0:443->443` |
| acdde82de383 | `postgres_registro_db` | `postgres:16-alpine` | Up 32 hours | `5432/tcp` (internal) |

---

## `nginx_registro_proxy` mounts (certs focus)

From `docker inspect nginx_registro_proxy` → `.Mounts`:

| Type | Name / Source | Destination in container | Mode |
|------|---------------|--------------------------|------|
| **volume** | **`sistema-registro-eventos_certbot_etc`** | `/etc/letsencrypt` | rw |
| **volume** | **`sistema-registro-eventos_certbot_var`** | `/var/lib/letsencrypt` | rw |
| bind | `/var/www/certbot` | `/var/www/certbot` | rw (ACME webroot; host dir present, empty listing) |
| bind | `/opt/sistema-registro-eventos/nginx/default.conf` | `/etc/nginx/conf.d/default.conf` | **ro** |

**Cert cutover rule:** reuse exact volume names:

- `sistema-registro-eventos_certbot_etc` → `/etc/letsencrypt`
- `sistema-registro-eventos_certbot_var` → `/var/lib/letsencrypt`
- keep bind `/var/www/certbot` for HTTP-01 if renewals stay on this host

Do **not** let a new Compose project create empty `*_certbot_etc` / `*_certbot_var` volumes and point nginx at them — TLS will break.

---

## Other container mounts (context)

### `postgres_registro_db`

| Type | Exact volume | Destination |
|------|--------------|-------------|
| volume | **`sistema-registro-eventos_postgres_data`** | `/var/lib/postgresql/data` |

### `flask_registro_app`

No mounts (`[]`). App image is self-contained; badge/QR host dirs under `/opt/sistema-registro-eventos/` are **not** bind-mounted into the running Flask container at inspect time.

---

## Disk (`df -h`)

| Filesystem | Size | Used | Avail | Use% | Mounted on |
|------------|------|------|-------|------|------------|
| `/dev/vda1` | 78G | 11G | 67G | **14%** | `/` |
| `/dev/vda15` | 105M | 6.1M | 99M | 6% | `/boot/efi` |
| tmpfs (run/shm/lock) | — | negligible | — | — | various |

**Verdict:** ample free space for dump + dual-stack temporary coexistence if needed. Disk is not a cutover blocker.

---

## Network

| Name | Driver |
|------|--------|
| `sistema-registro-eventos_registro-network` | bridge |

Legacy Compose network short name: `registro-network` → full name `sistema-registro-eventos_registro-network`.

---

## Host project tree (readonly listing)

`/opt/sistema-registro-eventos` contains (among others):

- `docker-compose.yml`
- `Dockerfile`, `requirements.txt`
- `backend/`, `frontend/`, `nginx/`
- `gafetes_guardados/`, `gafetes_elisa_guardados/`, `qrs_para_imprimir/`, `temp_print/`

These host directories matter for file-based assets even if the Flask container currently has no bind mounts.

---

## Cutover planning — volume reuse checklist

Use these **exact** names in any new Compose that must preserve live data/certs:

```yaml
volumes:
  postgres_data:
    external: true
    name: sistema-registro-eventos_postgres_data
  certbot_etc:
    external: true
    name: sistema-registro-eventos_certbot_etc
  certbot_var:
    external: true
    name: sistema-registro-eventos_certbot_var
```

**Or** start the new stack with Compose project name **`sistema-registro-eventos`** so auto-prefixed names match — still dangerous without migrate/import plan for Postgres schema.

### Absolute rules (from this inventory)

1. **Postgres live data** lives only in `sistema-registro-eventos_postgres_data`.
2. **TLS certs** live in `sistema-registro-eventos_certbot_etc` (+ `certbot_var` + `/var/www/certbot` webroot).
3. Never `docker compose down -v` against this project until soak + off-box backup confirmed.
4. A different project name without `external: true` creates empty sibling volumes and looks like “data/certs disappeared.”

---

## Raw commands executed (readonly)

```text
docker volume ls
docker volume ls -q
docker volume inspect <each>
docker ps
docker inspect nginx_registro_proxy  # Mounts + Labels
docker inspect postgres_registro_db  # Mounts + Labels
docker inspect flask_registro_app    # Mounts + Labels
df -h
docker network ls
ls /var/lib/docker/volumes
ls /var/www/certbot
ls /opt/sistema-registro-eventos
```

**No write/restart/deploy commands were run.**
