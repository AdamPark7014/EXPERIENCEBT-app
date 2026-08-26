# Audit 35 — Folder classification (`/opt` trees)

**Status:** READONLY SSH COMPLETE  
**Date:** 2026-07-31T05:18:11Z (UTC)  
**Host:** `root@147.182.128.128` (`marketplace-s-2vcpu-4gb-nyc1`)  
**Method:** Paramiko SSH, inspect-only (`ls`, `find -maxdepth 3`, `du`, `docker ps/inspect`). **No deletes, no compose mutations.**  
**Related:** `21-irreplaceable-media.md`, `24-delete-old-folders-NOGO.md`, `12-live-volume-inventory.md`, `31-volume-safety.md`

---

## Totals at capture

| Path | Size | Files | Role |
|------|------|-------|------|
| `/opt/sistema-registro-eventos` | **98M** | 118 | Live Flask Compose project (80/443) |
| `/opt/registro-eventos-app` | **92M** | 226 | Nest/Next staging Compose project (`:8080`) |

`/opt` also contains DigitalOcean/marketplace dirs (`containerd`, `digitalocean`) — out of scope.

**Both stacks running:** Flask (`flask_registro_app`, `nginx_registro_proxy`, `postgres_registro_db`) + staging (`registro_staging_*` from `/opt/registro-eventos-app`).

---

## Classification legend

| Class | Meaning |
|-------|---------|
| **KEEP forever** | Active Nest/Next (or permanent ops) home — do not remove as “cleanup.” |
| **migrate then archive** | Copy/checksum off-box (or into Nest volumes) **first**, then tar/cold-store; delete only after `24` GO. |
| **safe to delete later** | Regenerable / unused by Nest runtime; still **forbidden now** until rollback soak + `24` checkboxes. |
| **never delete** | Absolute ban (secrets, live TLS bind sources, or data only elsewhere until extracted). |

**Default today:** treat **entire** `/opt/sistema-registro-eventos` as **NO-GO for deletion** (`24-delete-old-folders-NOGO.md`). Classes below are **planned** disposition, not permission to `rm`.

---

## `/opt/sistema-registro-eventos` — top-level classification

| Top-level | Size | Class | Why |
|-----------|------|-------|-----|
| `.git/` | 7.4M | **migrate then archive** | Server-local git with unpushed deploy history; archive before tree removal. |
| `backend/` | 3.8M | **migrate then archive** | Flask code + **brand art** (`GALA DE ESTELLAS.png`, logos, `imagen*`) + **`backend/.env` secrets**. Migrate art → Nest assets; secrets → vault/new `.env` (never commit). |
| `frontend/` | 44K | **safe to delete later** | HTML templates only; Nest/Next does not load them (`29`). Keep until Flask rollback window closes. |
| `css/` | 20K | **safe to delete later** | Legacy stylesheets; not used by Next. Same rollback gate. |
| `nginx/` | 12K | **never delete** *(while Flask owns 80/443)* | Live bind: `nginx/default.conf` → `nginx_registro_proxy`. After cutover + soak: **migrate then archive** with rollback tarball. Contains `default.conf` + junk `default.con.save`. |
| `gafetes_guardados/` | **85M** | **migrate then archive** | 36 issued PDFs on host. **Do not delete** until checksum archive + Nest volume (`21`). |
| `gafetes_elisa_guardados/` | 4.0K | **never delete** *(until container extract)* | Host dir is **empty**. Real ~724 PDFs / ~2.0G live **only** in `flask_registro_app:/app/gafetes_elisa_guardados`. After `docker cp` + verify: empty host dir → **safe to delete later**. |
| `qrs_para_imprimir/` | 20K | **safe to delete later** | 4 PNGs; regenerable from DB/QR pipeline. Optional archive first. |
| `temp_print/` | 2.4M | **safe to delete later** | 26 print staging PNGs; regenerable. Optional archive. |
| `Dockerfile` | 4K | **never delete** *(until rollback closed)* | Required to rebuild Flask image for rollback. Then archive with tree. |
| `docker-compose.yml` | 4K | **never delete** *(until rollback closed)* | Live Compose for project `sistema-registro-eventos`. Then archive. |
| `requirements.txt` | 4K | **safe to delete later** | With Flask tree after soak. |

### Tree (maxdepth 3) — directories + key files (media filenames abbreviated)

```text
/opt/sistema-registro-eventos/
├── .git/…
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
├── backend/
│   ├── .env                    ← secrets
│   ├── app.py (+ .save, .save.1)
│   ├── exportar_qrs.py
│   ├── GALA DE ESTELLAS.png
│   ├── imagen.jpg / imagen1.png / logo-nexara-lockup.png
│   ├── __pycache__/…
│   └── tempCodeRunnerFile.py, hola.gitignore, .gitignore
├── frontend/
│   ├── alumnos.html
│   ├── empresarios.html
│   ├── escanear.html
│   └── eventoelisa.html
├── css/
│   ├── stylealum.css
│   ├── styleelisa.css
│   └── styleempre.css
├── nginx/
│   ├── default.conf            ← LIVE bind mount
│   └── default.con.save        ← junk typo backup
├── gafetes_guardados/          ← 36× Gafete_*.pdf
├── gafetes_elisa_guardados/    ← EMPTY on host
├── qrs_para_imprimir/          ← 4× QR_*.png
└── temp_print/                 ← Ticket_*.png + QR_*.png
```

**Critical non-host path:** container `/app/gafetes_elisa_guardados` → classify as **migrate then archive** / **never delete** until extracted (`21`).

---

## `/opt/registro-eventos-app` — top-level classification

| Top-level | Size | Class | Why |
|-----------|------|-------|-----|
| `apps/` | 936K | **KEEP forever** | Nest API + Next web — active staging/prod target. |
| `packages/` | 68K | **KEEP forever** | `@registro/shared`. |
| `infra/` | 44K | **KEEP forever** | Dockerfiles + nginx + cutover overlay. |
| `scripts/` | 188K | **KEEP forever** | Audits, runbooks, smoke. |
| `docker-compose.yml` | 8K | **KEEP forever** | Prod-shaped Compose. |
| `docker-compose.staging.yml` | 8K | **KEEP forever** | Live staging on `:8080`. |
| `docker-compose.dev.yml` / `.smoke.yml` | 4K ea | **KEEP forever** | Tooling. |
| `package.json` / `package-lock.json` | 4K / 284K | **KEEP forever** | Monorepo lockfile. |
| `.env.staging` | 4K | **never delete** | Staging secrets on host. |
| `.env.example` | 4K | **KEEP forever** | Template only. |
| `.dockerignore` / `.gitignore` / `.npmrc` / `README.md` | — | **KEEP forever** | Repo hygiene / docs. |
| `backend/` | 3.7M | **migrate then archive** | Flask leftover beside monorepo (brand PNGs duplicated). Migrate art → `apps/api/assets` / `apps/web/public/brand`; then archive. |
| `frontend/` | 44K | **safe to delete later** | Not used by Nest/Next runtime. |
| `css/` | 20K | **safe to delete later** | Same. |
| `gafetes_guardados/` | **85M** | **migrate then archive** | Duplicate of Flask host set (36 PDFs). Keep until primary archived + checksums. |
| `qrs_para_imprimir/` | 20K | **safe to delete later** | Regenerable duplicate. |
| `temp_print/` | 2.4M | **safe to delete later** | Regenerable duplicate. |
| `legacy/` | 4.0K | **KEEP forever** | Empty placeholder intended as post-cutover archive home — do not remove the concept; fill then retain. |
| `requirements.txt` | 4K | **safe to delete later** | Flask leftover in Nest tree. |

### Tree (maxdepth 3) — structure summary

```text
/opt/registro-eventos-app/
├── .dockerignore .env.example .env.staging .gitignore .npmrc README.md
├── package.json  package-lock.json
├── docker-compose.yml
├── docker-compose.staging.yml
├── docker-compose.dev.yml
├── docker-compose.smoke.yml
├── requirements.txt                 ← Flask leftover
├── apps/
│   ├── api/   (nest-cli, package.json, prisma/, src/, tsconfigs…)
│   └── web/   (app/, components/, hooks/, lib/, public/, next.config.js…)
├── packages/
│   └── shared/ (package.json, src/, tsconfig.json)
├── infra/
│   ├── README.md
│   ├── docker/ (Dockerfile.api, Dockerfile.web, docker-compose.cutover.yml, docker-compose.prod.yml)
│   └── nginx/  (default.conf, staging.conf)
├── scripts/
│   ├── audits/*.md
│   ├── runbooks/ (cutover-staging.md, rollback.md)
│   ├── cutover-checklist.md, e2e-smoke.*, migrate-legacy-note.md, audit-checklist.md
├── legacy/                          ← empty placeholder
├── backend/                         ← Flask copy + brand images
├── frontend/                        ← HTML copies
├── css/                             ← style*.css
├── gafetes_guardados/               ← 36 PDFs (dup)
├── qrs_para_imprimir/               ← 4 PNGs
└── temp_print/                      ← 26 PNGs
```

Working dir labels on staging containers confirm Compose root = `/opt/registro-eventos-app`.

---

## Outside these trees — **never delete**

| Asset | Class |
|-------|-------|
| Docker volume `sistema-registro-eventos_postgres_data` | **never delete** |
| Docker volumes `sistema-registro-eventos_certbot_etc` / `_certbot_var` | **never delete** |
| Host bind `/var/www/certbot` | **never delete** (while HTTP-01 renewals on host) |
| `/root/backups/registro/*.dump` (+ `.sha256`) | **never delete** / **KEEP forever** until superseded by newer verified backup |
| `flask_registro_app` image RW layer Elisa PDFs | **never delete** until `docker cp` archive verified |

Staging volumes (`registro_staging_*`) are **not** live backups; destroying them does not hurt prod DB/certs, but do not confuse them with production.

---

## Ordered disposition (when `24` eventually GO)

1. **Extract** container Elisa boletos → off-box + Nest `api_gafetes` legacy path.  
2. **Archive** host `gafetes_guardados` (both trees) + brand images + `backend/.env` (secrets vault).  
3. **Tar** full `/opt/sistema-registro-eventos` (compose + nginx + git) for rollback cold storage.  
4. Only then remove Flask host dirs classified **safe to delete later**.  
5. On REA: remove leftover `frontend/`, `css/`, Flask `requirements.txt`; move archived Flask code into `legacy/` if desired; **keep** `apps/`, `packages/`, `infra/`, compose, `.env.staging`.  
6. **Never** `docker compose down -v` on `sistema-registro-eventos`.

---

## Commands run (readonly)

```text
ls -la /opt
ls -la /opt/sistema-registro-eventos
ls -la /opt/registro-eventos-app
find … -maxdepth 3
du -sh (trees + top-level children)
docker ps -a (working_dir labels)
docker inspect nginx_registro_proxy (Mounts)
find … | wc -l
ls /root/backups/registro
```

**No files or containers were deleted or modified.**
