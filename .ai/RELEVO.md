# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge buyer-terror-ff6a13)

## 3 líneas
MP merge cerrado. buyer-ff6a13: kill naranja + HoldCountdown/cart/header SCSS; se conservan ProgressSteps y terrorNav.

## Hecho
- Merge `cursor/mp-checkout-terror` (health/gateway/UX/checklist; statement tenant-aware).
- Merge `cursor/buyer-terror-ff6a13`: remaps plata buyer; keep `.steps`/selectedSlot + terrorNav.
- Ya en main: design-tokens, manager/taquilla terror, buyer-p0, storefront-ux, domain-align, corporate-landing.

## A medias
- Por mergear: deploy-build-iter, ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke sandbox.

## Siguiente
1. Merges clean-ahead restantes.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/deploy-build-iter

## 3 líneas
Scripts/docs de iteración deploy: builds secuenciales con lock, `-Images` comma/`-Preset` (footgun `@()` detectado), `remote-recreate.sh` dry-run, path API limpia sin overlay. **No** se hizo push/recreate en prod. Falta Adam: sync scripts al VPS + recreate frontends/API cuando quiera.

## Hecho
- `docker/build.ps1` + `build.sh`: lock exclusivo `docker/.build.lock` (anti-race `.dockerignore`).
- `push-images-to-hetzner.ps1`: `-Images` string (split coma/espacio), `-Preset` frontends|api|all, `-DryRun` sin Docker, detecta `-SshKey` robado por `@()`.
- Nuevo `rebuild-and-push.ps1` (preset secuencial + `-Push` opcional) y `remote-recreate.sh` (`--dry-run`, `--force-recreate --no-deps`).
- `push-to-hetzner.ps1` también sube `remote-recreate.sh` + `DEPLOY-ITERATE.md`.
- Docs: `docs/DEPLOY-ITERATE.md` (loop frontends + § API limpia); updates HETZNER/deploy/docker README; notas en `api.Dockerfile` + `load-env.ts`.
- Worktree: `EXPERIENCEBT-app-deploy-iter` @ `cursor/deploy-build-iter`.

## A medias / falta vs pedido original
- Adam debe: `push-to-hetzner.ps1` (scripts) + cuando quiera `-Push` + `remote-recreate` manager/taquilla/web.
- Rebuild API limpia en VPS (quitar overlay Cmd/entrypoint-clean si sigue) — documentado, no ejecutado.
- Apex / `admin.` / MP / dump DO / rotar seed — sin cambio.
- Docker Desktop apagado en esta sesión → no build local de verificación.

## Siguiente
1. Adam: `pwsh -File deploy/scripts/push-to-hetzner.ps1` (solo plantillas/scripts).
2. Iterar UI: `rebuild-and-push.ps1 -Preset frontends -Push` → `remote-recreate.sh manager taquilla web`.
3. Cuando toque API: `-Preset api -Push` + recreate api (ver DEPLOY-ITERATE § API limpia).
>>>>>>> cursor/deploy-build-iter

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; traefik-main restart
