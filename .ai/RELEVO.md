# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/demo-access-control (worktree `EXPERIENCEBT-app-demo-access`)

## 3 líneas
Subdivision **Control de accesos** first-class en manager/demo: hub + escáner vivo + zonas + tráfico + validaciones + dispositivos. APIs reales `/access/zones|scans|devices`. Sin cutover DNS demo/panel.

## Hecho
- Nav group `access-control` (ia-panels pattern); escáner sale de Operación.
- Brand DEMO (FICTI) con `data-brand=experiencebt` B/N/plata; force local `?tenant=demo` / `NEXT_PUBLIC_EVENT_SLUG=demo`.
- Páginas `/access-control/*` + wire metrics/TicketScan/PosTerminal; stub honesto ScannerDevice.
- Docs en `docs/IMPORT-DEMO.md` (hosts + fuerza local).

## A medias
- Main puede tener merge ia-panels roto (conflict markers) — no mezclar desde este worktree sin revisar.
- Sibling agents: dispositivos extra / demo nav map / merge wave.

## Siguiente
1. Smoke local: admin con `?tenant=demo` → `/access-control`.
2. Merge a main cuando main esté limpio.
3. Adam: no DNS demo./panel → Hetzner.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
