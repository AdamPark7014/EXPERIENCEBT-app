# 44 — Flask tree removed; Nest-only production

**Date:** 2026-07-31

## Production

- Public site: Nest/Next on **80/443** (`registro_staging_*` containers via `docker-compose.prod-live.yml`)
- Health: `https://experiencebt.com.mx/health` → `{"ok":true,...}`
- Flask containers **removed**; host dir `/opt/sistema-registro-eventos` **deleted**
- Final Flask tar: `/root/backups/registro/flask_tree_final_*.tgz`
- Elisa PDF backups remain under `/root/backups/registro/media_rescue_*`
- Volumes **kept**: `sistema-registro-eventos_postgres_data`, certbot_*, `registro_staging_pg`

## Local monorepo

Removed from both workspaces: `backend/`, `frontend/`, `css/`, `gafetes_guardados/`, `qrs_para_imprimir/`, `temp_print/`, `legacy/`, `requirements.txt`.  
Brand assets live under `apps/web/public/brand` and `apps/api/assets/badges`.  
`.gitignore` blocks re-adding Flask tree.
