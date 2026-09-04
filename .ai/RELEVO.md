# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/access-multi-host
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-access-multi-host`

## 3 líneas
Access multi-host: terror + demo (FICTI) + panel/registro alineados en nav/RBAC/brand; live/devices/reports/scanner/capacity + gafete search/print 5×8. Sin DNS cutover.

## Hecho
- Inventory main vs `cursor/access-*` / demo / gafete / ticket-print (ver `docs/ACCESS-MULTI-HOST-SMOKE.md`).
- DEMO brand (`data-brand=demo`) + `legacy_demo`/`legacy_panel` + next.config hosts allowlist.
- Nav **Control de accesos** + PROMOTER informes-only; zones mutate sin PROMOTER; scan `ticket:scan`.
- Live ops, devices/terminals API, scan CSV/XLSX reports, scanner UX, capacity on ENTRY.
- Registro: search + `/buscar-gafete`/`/gafetes` + trgm migration + badge 5×8; taquilla face 5×8.
- Smoke: `docs/ACCESS-MULTI-HOST-SMOKE.md` + `.ai/SMOKE-GAFETES-SEARCH.md`.

## A medias / falta
- Merge formal a main cuando Adam diga (rama aislada).
- Adam: MP tokens + webhook + smoke terror checkout (previo).
- Rebuild/recreate api/fronts en Hetzner; migrate registro trgm en panel DB.
- UI analytics reports completa / latency polish de ramas hermanas (parcialmente cableado).

## Siguiente
1. Adam smoke hosts según checklist (terror/demo/panel).
2. Merge `cursor/access-multi-host` → main cuando OK.
3. Deploy iterate + migrate registro; **no** DNS cutover demo/panel/apex/admin.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
