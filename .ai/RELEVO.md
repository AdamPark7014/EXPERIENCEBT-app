# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** d3f4014

## 3 líneas
Mergeados en `main` los 2 tips pendientes: `entry-email-integrate` (c6e2a4f) y `access-multi-host` (2ac22a0). FICTI + smoke multi-host en repo. **Sin** `-Push` / recreate real / DNS — Adam aprueba deploy.

## Hecho (este turno)

### Merges
1. **`cursor/entry-email-integrate` → `4b251cb`** (tip `c6e2a4f` / `d55e389`)
   - Force resend **ADMIN/SUPER_ADMIN only** (admin + UI gates)
   - Admin `PATCH orders/:id/buyer-email` + optional resend/force
   - Taquilla/willcall: 403 resend after ENTRY; optional resend on email edit (no cashier force)
   - Kept main: scan latency `recordScan` + ranked willcall lookup
2. **`cursor/access-multi-host` → `d3f4014`** (tip `2ac22a0`)
   - Added `docs/ACCESS-MULTI-HOST-SMOKE.md`
   - `taquilla.demo.*` allowedOrigins (admin/web/taquilla next.config)
   - middleware: `legacy_demo` / `legacy_panel` pass-through
   - Prefer main sole-merge for scanner/hub/RBAC/FICTI brand (ya en main); deduped auto-merge clones (`assertZoneCapacity`, `RegisterTerminalDto`, query export)

### Ya en main (turno anterior, sigue vigente)
Print/gafete, access RBAC, latency/speed/PDA, reports, email-block sticky, willcall/resend, SKIP_ELISA, B/N/plata, ENTRY/EXIT `currentlyInside`

### Migraciones (aplicar en deploy — aún no en live)
- `packages/database`: `20260904140000_order_willcall_lookup_indexes`, `20260904140000_ticket_scan_latency`, `20260904200000_entry_email_delivery_block`
- `apps/registro-api`: `20260904140000_registration_lookup_indexes`, `20260904140000_registration_search_trgm`

## A medias / blockers
- DNS apex/admin/demo/panel siguen DO — **sin cutover**
- MP tokens + smoke checkout terror — Adam
- Deploy Hetzner: **necesita `-Push` + recreate real** — parado tras documentar (abajo)

## Live vs needs deploy

| Superficie | Live (Hetzner terror hoy) | Needs deploy |
|------------|---------------------------|--------------|
| API access ENTRY/EXIT + sticky email block + capacity + latency fields | Pre-`d0470bc` / pre-merges de hoy salvo lo ya recreado antes | **Sí** — migrate + rebuild `api` (+ worker si aplica) |
| Admin scanner/hub/reports/devices/FICTI demo brand | Parcial según último recreate | **Sí** — `manager` (admin) |
| Taquilla willcall reprint/resend/edit + email gates | Parcial | **Sí** — `taquilla` |
| Web storefront | Independiente de access email | Opcional con frontends preset |
| Registro gafete search/print + trgm | Si stack registro activo | migrate registro-api + rebuild registro si se usa |
| DNS demo/panel | Siguen DO | **No** cutover este turno |

**HEAD local:** `d3f4014` (ahead of `origin/main`). Push git a origin es aparte del image `-Push`.

## Deploy checklist exacto (Adam — aprobar `-Push`)

Docs: `docs/DEPLOY-ITERATE.md`, `docs/DEPLOY-HETZNER-TERROR.md`, `docs/ACCESS-MULTI-HOST-SMOKE.md`

### A) Dry-run primero (seguro, sin transfer)

```powershell
# Laptop — repo root
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset api -DryRun
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends -DryRun
```

```bash
# VPS (SSH) — solo imprime plan
cd /opt/experiencebt
bash scripts/remote-recreate.sh --dry-run api manager taquilla web
```

### B) Real (solo con OK de Adam)

```powershell
# Secuencial — NUNCA paralelo (dockerignore lock)
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset api -Push
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends -Push
# Opcional sync scripts/compose templates:
pwsh -File deploy/scripts/push-to-hetzner.ps1
```

```bash
# VPS
cd /opt/experiencebt
docker compose -f experiencebt-platform.yml exec api npx prisma migrate deploy
# o layout packages/database según imagen
bash scripts/remote-recreate.sh --dry-run api manager taquilla web
bash scripts/remote-recreate.sh api manager taquilla web
```

### C) Smoke post-deploy
- ENTRY → emailDeliveryBlocked sticky; EXIT no limpia; cashier resend 403; ADMIN force OK
- `/access/reports` como PROMOTER; scanner ops internal-only
- willcall reprint/resend/edit; gafete si registro
- `docs/ACCESS-MULTI-HOST-SMOKE.md` (terror; demo/panel sin cutover)

### No hacer
cutover DNS demo/panel/apex; recreate Traefik; nexara ACME; `git push --force`

## Siguiente
1. Adam: dry-run → aprobar `-Push` → migrate → recreate
2. Smoke access + email gates + print
3. MP tokens cuando listo

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
