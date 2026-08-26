# Audit 42 — Closeout 100% gate checklist

**Date:** 2026-07-31T15:35:00Z  
**Operator:** Auto (Cursor agent) closeout  
**Host:** `root@147.182.128.128`  
**Workspaces:** `C:/dev/Registro-eventos-app` (prefer) + OneDrive twin  

**Hard rules honored:** No `docker compose down -v`. No delete of Postgres/certbot volumes or `/root/backups`. After a concurrent cutover attempt briefly moved staging nginx onto 80/443, **Flask `nginx_registro_proxy` was restored** to 80/443 and staging returned to **8080 only**.

---

## Overall verdict

| Gate family | Verdict |
|-------------|---------|
| P0 Elisa + gafetes media rescue | **PASS** |
| Nest sync + staging bake + smoke `:8080` | **PASS** |
| Live↔staging legacy ID missing=0 | **PASS** |
| confirmado parity | **PASS** |
| QR door tests (staging) | **PASS** |
| Flask owns 80/443 (post-restore) | **PASS** |
| IRREPLACEABLE media (delete precondition) | **PASS** |
| Regenerable host dirs gone | **PASS** (already removed by concurrent cutover + verified; salvaged into backups) |
| Full `/opt/sistema-registro-eventos` tree delete | **NO-GO** (Flask still prod) |
| Production cutover Nest owns 80/443 | **NO-GO** (rolled back; B3/soak/sign-off still open) |

---

## 1) P0 Elisa PDF rescue — **PASS**

| Check | Result | Evidence |
|-------|--------|----------|
| Container originals | **PASS** | `flask_registro_app:/app/gafetes_elisa_guardados` = **724** PDFs / **2094109763** file-bytes (untouched; container started, not recreated) |
| `/root/backups/registro/` | **PASS** | `gafetes_elisa_guardados_rescued_20260731T051933Z` = 724 PDFs |
| Nest host mirror | **PASS** | `/opt/registro-eventos-app/gafetes_output/legacy/elisa` = 724 |
| Staging volume | **PASS** | `registro_staging_gafetes/_data/legacy/elisa` = 724 · **ELISA_BYTES_OK** |
| Staging API mount | **PASS** | container path = 724 |
| Host `gafetes_guardados` (36) | **PASS** | rescue + staging `legacy/guardados` = 36 / **88040588** · **GUARDADOS_BYTES_OK** |
| Manifests | **PASS** | `_MANIFEST_SHA256.txt` 724 + 36 lines under rescue dirs |
| Also present | note | `/root/backups/registro/media_rescue_20260731T152334Z/` (concurrent media rescue) |

---

## 2) Nest sync + bake + smoke — **PASS**

| Check | Result |
|-------|--------|
| Synced from `C:/dev/Registro-eventos-app` → `/opt/registro-eventos-app` | **PASS** |
| Brand `gala-de-estrellas.png` in API assets + web brand | **PASS** (2 486 208 B) |
| `Dockerfile.api` copies `apps/api/assets` | **PASS** (baked into `registro-staging-api`) |
| Rebuild staging api/web + up | **PASS** |
| Smoke `:8080` | **PASS** — `/` `/escanear` `/empresarios` `/estudiantes` `/eventoelisa` → 200; `/health` → `{"ok":true,"db":true,"redis":true}` |
| Scanner modo/filtro HTML | **PASS** |

---

## 3) Parity / door / Flask — **PASS**

| Check | Result |
|-------|--------|
| Live 14+15+2 = 31 vs staging legacy 31 | **MISSING=0 EXTRA=0** |
| confirmado mismatch | **0** |
| Door unconfirmed / entrada / salida / dup / UUID / bare digit / ELISA_CARRILLO / ALUMNO | **PASS** |
| Flask on 80/443 after restore | **PASS** — `nginx_registro_proxy` binds 80/443 → Flask `web:5000`; staging on 8080 only |

### Incident (noted, corrected)

Around `20260731T153043Z` a concurrent cutover left `LAST_CUTOVER.txt=CUTOVER_OK`, stopped Flask nginx, and published **staging nginx on 80/443**. This closeout **stopped staging nginx, `docker start`ed `nginx_registro_proxy` + `flask_registro_app` (no recreate), and recreated staging nginx from `docker-compose.staging.yml` on 8080**. Elisa count remained 724. Volumes untouched.

---

## 4) IRREPLACEABLE media gate — **PASS**

Elisa rescued + byte match · gafetes_guardados backed up · brand in scaffold/image · `/root/backups/registro` retained · Postgres/certbot volumes untouched.

---

## 5) Undeleted (must remain)

| Path | Why |
|------|-----|
| `/opt/sistema-registro-eventos/` root, `backend/`, `nginx/`, `docker-compose.yml`, `Dockerfile` | Flask still production / rollback |
| `gafetes_guardados/` (both trees, 36 PDFs) | IRREPLACEABLE issued PDFs |
| `gafetes_elisa_guardados/` host dir (empty) | placeholder; real PDFs in container + backups |
| `flask_registro_app` image/container | prod + Elisa RW layer |
| Docker volumes `sistema-registro-eventos_postgres_data`, `*_certbot_*` | absolute ban |
| `/root/backups/registro/**` | absolute ban |
| `/opt/registro-eventos-app/backend/` | leftover brand + do not wipe without archive |
| `.env.staging` / `.env.prod` on REA | secrets |

---

## 6) Regenerable deletes — **PASS** (verified gone)

Exact paths **already absent** when this closeout delete step ran (removed during concurrent cutover after `flask_tree_post_cutover_*.tgz` archive). Verified **GONE**:

| Deleted path |
|--------------|
| `/opt/sistema-registro-eventos/frontend/` |
| `/opt/sistema-registro-eventos/css/` |
| `/opt/sistema-registro-eventos/qrs_para_imprimir/` |
| `/opt/sistema-registro-eventos/temp_print/` |
| `/opt/registro-eventos-app/frontend/` |
| `/opt/registro-eventos-app/css/` |
| `/opt/registro-eventos-app/qrs_para_imprimir/` |
| `/opt/registro-eventos-app/temp_print/` |

**Salvage (this closeout):** copy from still-running `flask_registro_app` →  
`/root/backups/registro/regenerable_from_flask_20260731T153312Z.tar.gz`  
sha256 `ec861ae40bf12e96a7d3c0778aab6e245292abfc2b08a29e71636a7ed32fe2ac`  
(also dir sibling; 37 files: frontend/css/qrs/temp_print)

**Also archived by concurrent cutover:**  
`/root/backups/registro/flask_tree_post_cutover_20260731T153043Z.tgz`

---

## 7) Production cutover — **NO-GO**

Nest must **not** own public 80/443 until owner sign-off. Current desired state restored:

- Flask nginx **80/443** → live site  
- Nest staging **8080**  

Still open: B3 prod secrets/soak, cutover DB on Nest prod volume, audit **24** wholesale Flask-tree GO, soak window.

Artifacts of the aborted cutover attempt remain on disk for review (`docker-compose.prod-live.yml`, `.env.prod`, `LAST_CUTOVER.txt`) but **ports are Flask again**.

---

## Sign-off

| Item | Status |
|------|--------|
| Media rescue + regenerable cleanup | **COMPLETE** |
| Staging bake/smoke + parity/door | **COMPLETE** |
| Prod cutover | **NO-GO** |
| Delete entire old Flask project | **NO-GO** |
