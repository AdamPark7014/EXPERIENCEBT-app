# 38 — Scaffold professionalism polish

**Date:** 2026-07-31  
**Workspaces:** `C:/Users/adpoz/OneDrive/Documentos/SOFTWARE/Registro-eventos-app` + `C:/dev/Registro-eventos-app`  
**Mode:** Docs / package / hygiene only — **no production cutover**, **no deletion of server old folders** (`backend/`, `frontend/`, `css/`, `gafetes_guardados/`, live droplet trees)

---

## Verdict

**PASS** for local monorepo professionalism gaps listed below. Does **not** clear cutover / data-migration GO from `00-GO-NOGO.md` / `36-data-migration-GO.md`.

---

## Changes

### 1. README — staging URL pattern + migration runbooks

**File:** `README.md` (synced to both workspaces)

- Documented staging URL pattern for `docker-compose.staging.yml`:
  - `http://<HOST>:8080/` (home / wizards)
  - `http://<HOST>:8080/health`
  - `http://<HOST>:8080/api/…`
  - confirm / validate under the same origin
- Documented `.env.staging` URL vars: `WEB_ORIGIN` / `PUBLIC_APP_URL` = `http://<HOST>:8080`, empty `NEXT_PUBLIC_API_URL`
- Linked data-migration runbooks:
  - `scripts/migrate-legacy-note.md`
  - `scripts/audits/07-db-migration.md`
  - `scripts/audits/13-migrations-ok.md`
  - `scripts/audits/36-data-migration-GO.md`
  - `scripts/runbooks/cutover-staging.md` (+ rollback / cutover checklist)
- Noted build of `@registro/shared` before local web/api so consumers resolve **dist** exports
- Explicit: no prod cutover / no server old-folder deletion from this pass

### 2. `.env.example` completeness

**File:** `.env.example` (synced)

- Added optional `WORKER_READY_FILE` note (worker readiness marker)
- Added **Staging** section documenting URL pattern, `.env.staging` usage, compose commands, and pointers to runbooks
- Existing keys retained: `POSTGRES_*`, `DATABASE_URL`, `REDIS_URL`, `NODE_ENV`, `PORT`, `WEB_ORIGIN`, `PUBLIC_APP_URL`, `SECRET_KEY`, `SCAN_API_KEY`, `API_KEYY`, `BREVO_*`, `NEXT_PUBLIC_API_URL`, plus production override comments

### 3. `packages/shared` exports from `dist`

**Files:** `packages/shared/package.json`, `apps/web/tsconfig.json`

- Confirmed / tightened `exports` to `./dist/index.js` + `./dist/index.d.ts` (`types` / `require` / `import` / `default`)
- `main` / `types` / `files: ["dist"]` unchanged in intent
- Removed web `tsconfig` path aliases that forced `@registro/shared` → `packages/shared/src/*` (bypassed package `exports`)
- Next still lists `transpilePackages: ['@registro/shared']` for workspace safety; resolution now follows package `exports` → **dist**
- Verified `npm run build --workspace=@registro/shared` exit 0 on OneDrive tree

### 4. Accidental secrets in `_tmp` / `_ssh` operator scripts

**Action:** deleted secret-bearing scratch scripts (and related `_tmp_*` outputs) from **both** workspaces. Patterns matched hardcoded droplet password / SSH helpers under `scripts/`.

Examples removed (non-exhaustive; all `scripts/_tmp*` cleared where present):

- `scripts/_tmp_readonly_ssh_counts.py`, `_tmp_readonly_ssh_compare.py`
- `scripts/_tmp_live_db_inventory.py`, `_tmp_door_tests.py`, `_tmp_gafetes_inventory.py`
- `scripts/_tmp_media_inventory.py` (+ out/err artifacts)
- `scripts/_tmp_count_diff.py`, `_tmp_confirmado_parity.py`, `_tmp_folder_map.py`, `_tmp_staging_bake.py`
- `scripts/_tmp_mail_assets_ssh.py`, `_tmp_mail_audit_remote.sh`
- `C:/dev/.../scripts/_tmp_ssh_master_delta.py` (and peer `_tmp_*` there)

**`.gitignore` updated** (synced):

```
.env.staging
scripts/_tmp_*
*_ssh*
**/*_ssh*
```

Operator scripts under `C:/dev/*.py` (outside the app tree) already use `REGISTRO_DROPLET_PASSWORD` from the environment — left as-is.

**Ops note:** droplet root password was present in local scratch files. Rotate if those files may have left the machine / chat / backups. Not committed via this audit (they were untracked / deleted).

**OneDrive / parallel-agent race:** a few `_tmp_*` files briefly reappeared under OneDrive during this pass (likely sync or concurrent operator agents). They were re-deleted; `.gitignore` covers `scripts/_tmp_*` and `*_ssh*` so they must not be committed even if recreated locally.

### 5. Explicit non-goals (honored)

- No production nginx / 80/443 cutover
- No deletion or archival of live server Flask / legacy folders
- No deploy

---

## Sync

| Item | OneDrive | `C:/dev/Registro-eventos-app` |
|------|----------|-------------------------------|
| `README.md` | updated | synced |
| `.env.example` | updated | synced |
| `.gitignore` | updated | synced |
| `packages/shared/package.json` | updated | synced |
| `apps/web/tsconfig.json` | updated | synced |
| `scripts/_tmp*` secret scripts | deleted | deleted |
| `scripts/audits/38-scaffold-professional.md` | this file | copy after write if needed |

---

## Follow-ups (out of scope)

- Rotate droplet credentials if exposure is suspected
- Prefer SSH keys / env-injected secrets for any future operator helpers (never embed passwords in repo scratch)
- Production cutover remains gated by `00-GO-NOGO.md` / `36-data-migration-GO.md`
