# 41 — Elisa / gafetes PDF rescue

**Date:** 2026-07-31  
**Host:** `147.182.128.128`  
**Mode:** Copy-only rescue (no Flask recreate, no `down -v`)

## Result: **PASS**

| Source | Count | Destination |
|--------|------:|-------------|
| `flask_registro_app:/app/gafetes_elisa_guardados` | **724** (~2.0G) | `/root/backups/registro/media_rescue_20260731T152334Z/gafetes_elisa_guardados` |
| Same | 724 | `/opt/registro-eventos-app/gafetes_output/legacy/elisa` |
| Same | 724 | Docker volume `registro_staging_gafetes` → `/legacy/elisa` |
| Host `…/gafetes_guardados` | **36** (~85M) | backup + staging legacy + volume `/legacy/gafetes_guardados` |

Pointer file: `/root/backups/registro/LAST_MEDIA_RESCUE.txt`

## Safety

- Flask / nginx / postgres containers still **running** after copy
- Live HTTPS 200; staging `:8080/health` ok
- Originals left in place (copy, not move)
- **Do not** recreate `flask_registro_app` until backups verified offline if desired

## Gate impact

IRREPLACEABLE media rescue checkbox → **PASS** for delete-old-folders gate (regenerable code dirs only; not wholesale Flask tree while 80/443 still Flask).
