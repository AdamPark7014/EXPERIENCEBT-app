# Audit 21 — Irreplaceable media inventory (live + `/opt`)

**Status:** READONLY SSH COMPLETE (primary capture)  
**Date:** 2026-07-31T05:02:37Z (capture)  
**Host:** `root@147.182.128.128`  
**Method:** Paramiko SSH, inspect-only (`docker ps/inspect/exec`, `find`, `du`, `ls`). No compose up/down, no volume rm, no deletes.  
**Follow-up note:** A second SSH pass for `docker export` / UpperDir confirmation timed out (TCP/22 filtered after capture; ICMP still OK). Classifications below use the successful capture; Elisa risk is already proven without that pass.

**Disk at capture:** `/` 78G, **21G used / 57G free (27%)**.

---

## Executive verdict

| Priority | Finding |
|----------|---------|
| **P0** | **`/app/gafetes_elisa_guardados` inside `flask_registro_app` holds ~724 PDFs (~2.0G).** Host path `/opt/sistema-registro-eventos/gafetes_elisa_guardados` is **empty**. Flask has **no bind mounts**. This is the only live copy found. |
| **P0** | **`gafetes_guardados`**: 36 PDFs, **85M** on host *and* inside the Flask image/container (same filenames). Also duplicated under `/opt/registro-eventos-app/gafetes_guardados`. |
| **P1** | Brand/source images under `backend/` (`GALA DE ESTELLAS.png`, logos, etc.) on both `/opt` trees. Nest expects cartel at `apps/api/assets/badges/gala-de-estrellas.png`. |
| **P1** | Live Flask stack has **no Docker volume for media** — only Postgres + certbot volumes. Generated media lives in the **baked image and/or container RW layer**. |
| — | Staging Nest volumes `registro_staging_gafetes` / `registro_staging_uploads` exist and are **empty** (0 files). |

**Never delete anything classified IRREPLACEABLE.** Prefer `docker cp` / off-box archive first.

---

## Classification legend

| Class | Meaning |
|-------|---------|
| **IRREPLACEABLE** | Only copy, issued artifacts, or source brand art. Do **not** delete. Migrate/archive before any recreate/`rmi`. |
| **regenerable** | Can be rebuilt from DB + badge/QR pipeline (after Nest parity). Keep until cutover soak. |
| **junk** | Empty dirs, scratch configs, or empty staging volumes. Still do not mass-delete during cutover without checklist. |

---

## Flask vs bind mounts (critical)

Live Compose (`/opt/sistema-registro-eventos/docker-compose.yml`):

- `web` (`flask_registro_app`): **no `volumes:`** — code and media dirs are **baked into** `sistema-registro-eventos-web:latest`.
- `nginx`: certbot volumes + bind `./nginx/default.conf` + `/var/www/certbot`.
- `db`: named volume `postgres_data` only.

`docker inspect flask_registro_app` → **`Mounts: []`**.

### Host vs container comparison (capture)

| Path (relative `/app` or host project) | Host `/opt/sistema-registro-eventos` | Inside `flask_registro_app` |
|----------------------------------------|--------------------------------------|-----------------------------|
| `gafetes_elisa_guardados` | **0 files / 4.0K** | **724 files / ~2.0G** |
| `gafetes_guardados` | **36 PDFs / 85M** | **36 PDFs / 85M** |
| `qrs_para_imprimir` | 4 PNGs / 20K | 4 PNGs / 20K |
| `temp_print` | 26 PNGs / 2.4M | 26 PNGs / 2.4M |
| `backend/gafetes`, `*/static`, `uploads` | missing | missing |

**Implication:** Recreating/removing `flask_registro_app` or `docker image rm sistema-registro-eventos-web` without first copying Elisa PDFs out can destroy **~2G of issued boletos** that are **not** on the host tree.

Safe extract (when SSH is available again) — copy only, no delete:

```bash
mkdir -p /root/backups/registro/elisa_gafetes_$(date -u +%Y%m%dT%H%M%SZ)
docker cp flask_registro_app:/app/gafetes_elisa_guardados/. /root/backups/registro/elisa_gafetes_.../
# then off-box (scp/rsync). Do NOT docker rm / compose down -v beforehand.
```

---

## Inventory by path

### A. Live Flask container (primary for Elisa)

| Location | Size | Count | Samples | Class |
|----------|------|-------|---------|-------|
| `/app/gafetes_elisa_guardados/` | **~2.0G** | **724** PDFs | `Boleto_ELISA_242KAROLMARÍALEÓNVARGAS.pdf`, `Boleto_ELISA_2743ALEJANDRAMICHELOCAÑAPLATAS.pdf`, `Boleto_ELISA_5MARIANALOPEZRODRIGUEZ.pdf` | **IRREPLACEABLE** |
| `/app/gafetes_guardados/` | 85M | 36 PDFs | `Gafete_ALUMNO_6045_DIEGO_JUAREZ_VERGARA.pdf`, `Gafete_ELISA_30_DIEGO_JUAREZ_VERGARA.pdf` | **IRREPLACEABLE** |
| `/app/qrs_para_imprimir/` | 20K | 4 PNGs | `QR_2713_diegooooo.png`, `QR_2781_estrella_nuevo.png`, `QR_2849_roberto.png`, `QR_2917_ing_luis.png` | regenerable |
| `/app/temp_print/` | 2.4M | 26 PNGs | `Ticket_4957_Alejandro_gonzalezu.png`, `QR_3597_antonio_ramirez.png` | regenerable |
| `/app/backend/*.{png,jpg}` | (same as host backend) | 4 images | see brand table | **IRREPLACEABLE** (source art) |

Container at capture: `flask_registro_app` / image `sistema-registro-eventos-web` / Up ~29h / **Mounts none**.

---

### B. `/opt/sistema-registro-eventos` (live Flask project dir) — **98M** total

| Path | Size | Count / types | Samples | Class |
|------|------|---------------|---------|-------|
| `gafetes_guardados/` | **85M** | 36× `.pdf` (88 040 588 B) | `Gafete_ALUMNO_6181_…pdf`, `Gafete_ELISA_CARRILLO_1_…pdf`, `Gafete_ELISA_CARRILLO_2_ANTONIO_RAMIREZ.pdf` | **IRREPLACEABLE** |
| `gafetes_elisa_guardados/` | 4.0K | **0 files** | — | junk (empty dir; real data is **in container**) |
| `qrs_para_imprimir/` | 20K | 4× `.png` (1 648 B) | `QR_2849_roberto.png`, `QR_2713_diegooooo.png`, `QR_2781_estrella_nuevo.png`, `QR_2917_ing_luis.png` | regenerable |
| `temp_print/` | 2.4M | 26× `.png` (2 357 361 B) | `Ticket_3801_diegooooo.png`, `Ticket_4005_ivaan_camargo.png`, `QR_2985_diego_juarez_vergara.png` | regenerable |
| `backend/GALA DE ESTELLAS.png` | (part of backend 3.8M) | 1 PNG | cartel for badges | **IRREPLACEABLE** |
| `backend/logo-nexara-lockup.png` | | 1 PNG | brand lockup | **IRREPLACEABLE** |
| `backend/imagen1.png` | | 1 PNG | static image | **IRREPLACEABLE** |
| `backend/imagen.jpg` | | 1 JPG | static image | **IRREPLACEABLE** |
| `backend/gafetes/`, `backend/static/`, `backend/uploads/` | — | **missing** | — | n/a |
| `frontend/`, `css/` | 44K / 20K | HTML/CSS only (no media files found) | — | regenerable (code) |
| `nginx/default.conf` | 12K dir | conf | live proxy config | regenerable (in git/infra) |
| `nginx/default.con.save` | | backup conf | typo `.save` | junk |

**Full `gafetes_guardados` filenames observed (36):**  
`Gafete_ALUMNO_{5841,5909,5977,6045,6113,6181,6249,6317,6385,6521,6589,6725}_DIEGO_JUAREZ_VERGARA.pdf`  
`Gafete_ELISA_{3,4,5,6,8,9,10,11,12,15,16,17,18,19,20,22,25,26,30,32,33,35}_DIEGO_JUAREZ_VERGARA.pdf`  
`Gafete_ELISA_CARRILLO_1_DIEGO_JUAREZ_VERGARA.pdf`, `Gafete_ELISA_CARRILLO_2_ANTONIO_RAMIREZ.pdf`

Host media glob under this tree: **70** media files (~PDFs+PNGs+JPGs); Elisa boletos **not** included because they are not on the host.

---

### C. `/opt/registro-eventos-app` (Nest/Next scaffold on server) — **92M** total

| Path | Size | Count | Notes | Class |
|------|------|-------|-------|-------|
| `gafetes_guardados/` | **85M** | 36 PDFs | Same set as Flask host tree (copy/sibling) | **IRREPLACEABLE** (duplicate — keep until primary archived) |
| `qrs_para_imprimir/` | 20K | 4 PNGs | Same as Flask | regenerable |
| `temp_print/` | 2.4M | 26 PNGs | Same as Flask | regenerable |
| `backend/*.{png,jpg}` | ~3.7M dir | same 4 brand files | Legacy tree still present beside monorepo | **IRREPLACEABLE** |
| `gafetes_elisa_guardados/` | — | **MISSING** | Elisa boletos **not** copied here | — |
| `apps/web/public/brand/gabor-logo.svg` | 775 B | 1 SVG | Next brand | **IRREPLACEABLE** (shipped brand) |
| `apps/web/public/robots.txt` | | | | regenerable |
| `apps/api/gafetes_output/` (host path) | — | missing | Data is meant for **Docker volume**, not bind path | — |
| `apps/api/uploads/` (host path) | — | missing | Same | — |
| `legacy/` | 4.0K | empty-ish | placeholder | junk/empty |

Media glob: **71** files (Flask copy set + `gabor-logo.svg`).

---

### D. Docker volumes that hold files

| Exact volume | Mounted on | Size / files | Media? | Class |
|--------------|------------|--------------|--------|-------|
| `sistema-registro-eventos_postgres_data` | `postgres_registro_db` → `/var/lib/postgresql/data` | ~64M / ~1302 files | DB (not badge PDFs) | **IRREPLACEABLE** (registration source of truth) |
| `sistema-registro-eventos_certbot_etc` | nginx → `/etc/letsencrypt` | ~100K / 14 files | TLS for `experiencebt.com.mx` | **IRREPLACEABLE** (ops) |
| `sistema-registro-eventos_certbot_var` | nginx → `/var/lib/letsencrypt` | 4.0K / 0 | empty work dir | regenerable |
| `/var/www/certbot` (bind) | nginx ACME webroot | 4.0K / 0 | empty | regenerable |
| `registro_staging_pg` | staging DB | ~48M | staging only | regenerable (staging) |
| `registro_staging_redis` | staging redis | 36K | AOF/RDB | regenerable (staging) |
| `registro_staging_gafetes` | api/worker → `/app/apps/api/gafetes_output` | **0 files** | intended Nest badge output | empty |
| `registro_staging_uploads` | api/worker → `/app/apps/api/uploads` | **0 files** | intended uploads | empty |
| `registro_staging_certbot_var` | staging nginx | 0 files | | empty |

**There is no live Docker volume for Flask gafetes/QRs.** Media is image/RW-layer + host directories that are **not mounted**.

New prod Compose (`docker-compose.yml`) expects:

- `api_gafetes` → `/app/apps/api/gafetes_output`
- `api_uploads` → `/app/apps/api/uploads`

---

### E. Local monorepo scaffold (dev machine) — migration targets already stubbed

| Path | Size | Class |
|------|------|-------|
| `apps/api/assets/badges/gala-de-estrellas.png` | 2 486 208 B (~2.4M) | **IRREPLACEABLE** once verified = live cartel |
| `apps/web/public/brand/gabor-logo.svg` | 775 B | **IRREPLACEABLE** (web brand) |

---

## Running containers at capture

| Name | Image | Role |
|------|-------|------|
| `flask_registro_app` | `sistema-registro-eventos-web` | Live Flask (no mounts) |
| `nginx_registro_proxy` | `nginx:alpine` | :80/:443 + certs |
| `postgres_registro_db` | `postgres:16-alpine` | Live DB volume |
| `registro_staging_*` | Nest staging stack | Isolated; gafetes/uploads volumes empty |

---

## Migration map — old path → Nest/Next home

| Old location | Class | Must live in new scaffold |
|--------------|-------|---------------------------|
| **Container** `/app/gafetes_elisa_guardados/*.pdf` (~724, ~2.0G) | **IRREPLACEABLE** | Docker volume `api_gafetes` → `/app/apps/api/gafetes_output/legacy/elisa/` (archive). Optional HTTP later; do **not** rely on Flask RW layer. |
| Host `/opt/sistema-registro-eventos/gafetes_guardados/` | **IRREPLACEABLE** | Same volume → `/app/apps/api/gafetes_output/legacy/gafetes_guardados/` |
| `/opt/registro-eventos-app/gafetes_guardados/` | **IRREPLACEABLE** (dup) | Same archive; dedupe after checksum verify |
| Host `gafetes_elisa_guardados/` (empty) | junk empty | Ignore; fill only from **container** extract |
| `qrs_para_imprimir/` (host + container) | regenerable | `/app/apps/api/gafetes_output/legacy/qrs_para_imprimir/` **or** regenerate from `legacyNumericId` |
| `temp_print/` | regenerable | `/app/apps/api/gafetes_output/legacy/temp_print/` archive; not required for Nest runtime |
| `backend/GALA DE ESTELLAS.png` | **IRREPLACEABLE** | `apps/api/assets/badges/gala-de-estrellas.png` (BadgeService already resolves this name) |
| `backend/logo-nexara-lockup.png` | **IRREPLACEABLE** | `apps/web/public/brand/logo-nexara-lockup.png` and/or `apps/api/assets/badges/` |
| `backend/imagen1.png`, `backend/imagen.jpg` | **IRREPLACEABLE** | `apps/web/public/brand/` (or `apps/api/assets/`) until mail/PDF usage confirmed |
| `apps/web/public/brand/gabor-logo.svg` | **IRREPLACEABLE** | stays `apps/web/public/brand/gabor-logo.svg` |
| Live uploads (none found) | — | New writes → volume `api_uploads` → `/app/apps/api/uploads` |
| New Nest-generated PDFs | regenerable going forward | volume `api_gafetes` → `/app/apps/api/gafetes_output/` (non-legacy) |
| `sistema-registro-eventos_postgres_data` | **IRREPLACEABLE** | Import into Nest DB volume (see audits 07/13); not a media copy |
| `sistema-registro-eventos_certbot_etc` (+ `certbot_var`) | **IRREPLACEABLE** | Mount into new nginx via `docker-compose.cutover.yml` external names |
| Staging `registro_staging_gafetes` / `_uploads` | empty | Keep for rehearsal; seed with `docker cp` of legacy archive for dry-run |

### Suggested volume layout (Nest)

```text
api_gafetes (volume) /app/apps/api/gafetes_output/
  ├── legacy/
  │   ├── elisa/                 ← from flask:/app/gafetes_elisa_guardados
  │   ├── gafetes_guardados/     ← from host or flask gafetes_guardados
  │   ├── qrs_para_imprimir/
  │   └── temp_print/
  └── <new runtime PDFs>

api_uploads (volume) /app/apps/api/uploads/
  └── (empty today; future uploads)

apps/api/assets/badges/          ← baked into API image (cartel/logos)
apps/web/public/brand/           ← baked into web image (SVG/PNG brand)
```

---

## Absolute rules (media)

1. **Never delete** Elisa boletos, `gafetes_guardados` PDFs, brand/source images, Postgres volume, or certbot_etc.
2. **Extract Elisa from `flask_registro_app` before** any recreate/`rmi`/prune of that image or container.
3. Host `gafetes_elisa_guardados` being empty is **not** proof that Elisa media is gone — it lives in the container.
4. Do **not** `docker compose down -v` on `sistema-registro-eventos`.
5. Staging empty gafetes/uploads volumes are expected; do not point Nest at Flask container RW as a volume.

---

## Commands used (readonly)

```text
docker ps / inspect (Mounts, Labels)
docker volume ls + du on mountpoints
docker exec flask_registro_app — find/du/ls on /app/gafetes*, qrs, temp_print, backend
ls/du/find on /opt/sistema-registro-eventos and /opt/registro-eventos-app
df -h
```

**No write/restart/deploy/delete commands were run against live data.** (A later follow-up SSH for `docker export` did not complete — port 22 filtered.)

---

## Related audits

- `12-live-volume-inventory.md` — named volumes / certs / Postgres  
- `06-infra-cutover.md`, `scripts/runbooks/cutover-staging.md` — dual-stack rules  
- `migrate-legacy-note.md` — protected `gafetes_guardados` / backend assets  
