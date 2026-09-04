# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (ver `git rev-parse HEAD` tras cerrar)

## 3 líneas
Merge en curso: `cursor/entry-email-integrate` (ADMIN-only force resend + buyer-email gates). Siguiente: `cursor/access-multi-host`. Sin DNS cutover.

## Hecho (en main hoy)

### Print / gafete
- `cursor/gafete-search-print` — búsqueda gafete rank + `/gafetes` PDA print
- `cursor/print-lookup-fast` — índices + AbortController ranked lookup (buscar/willcall/registro)
- `cursor/ticket-print-5x8` — face 5x8 + thermal wrap

### Access core / RBAC
- `cursor/access-promoter-rbac` — PROMOTER = informes only; ops `ticket:scan` + `access:manage`
- `cursor/demo-access-control` (a005533+) — hub `/access-control` + FICTI demo brand
- `cursor/demo-access-hub` (+ hub-rbac tip) — ops internal-only
- `cursor/access-capacity-audit` / `cursor/access-entry-exit-rules` — ya estaban (ahead=0)
- `cursor/entry-email-block` + **`cursor/entry-email-integrate`** — sticky `emailDeliveryBlocked`; force resend ADMIN/SUPER_ADMIN only; cashier resend 403 after ENTRY; admin PATCH buyer-email + optional resend
- `cursor/access-analytics-reports` — `/access/reports` KPIs+CSV; ops keep scanner hub

### Access UX / ops
- `cursor/access-scan-latency` (+ live dashboard tip) — `serverMs`/`clientLatencyMs` + live KPIs
- `cursor/access-scan-speed` — zona + haptic PDA
- `cursor/access-live-dashboard` — vía latency tip
- `cursor/access-devices-terminals` — PosTerminal panel bajo Control de accesos
- `cursor/scanner-terror-ux` — `/scanner/mobile` kiosk + gate PROMOTER
- `cursor/pwa-ops-harden` — standalone PWA PDA

### Otros
- `cursor/order-resend-edit-email` — resend + editar correo comprador
- `cursor/taquilla-willcall-actions` — Reimprimir / Reenviar / editar email en POS
- `cursor/import-skip-elisa` — `SKIP_ELISA` demo-safe
- Prefs: B/N/plata, `.com.mx`, ENTRY/EXIT `currentlyInside`, promoter reports-only

### Migraciones nuevas (aplicar en deploy)
- `packages/database`: `20260904140000_order_willcall_lookup_indexes`, `20260904140000_ticket_scan_latency`, `20260904200000_entry_email_delivery_block`
- `apps/registro-api`: `20260904140000_registration_lookup_indexes`, `20260904140000_registration_search_trgm`

## A medias / no mergeado
- `cursor/access-multi-host` (2ac22a0) — pendiente merge cuidadoso (FICTI brand + smoke doc)
- DNS apex/admin/demo/panel siguen en DO — **sin cutover**
- MP tokens + smoke checkout terror — blocker Adam
- `packages/database/generated/client` puede necesitar `prisma generate` tras migrate (se prefirió schema fuente)

## Deploy checklist (Adam — no agent DNS / no force-push)

Docs: `docs/DEPLOY-ITERATE.md`, `docs/DEPLOY-HETZNER-TERROR.md`

1. **Migrate API DB** (VPS, tras pull/sync):
   ```bash
   cd /opt/experiencebt
   docker compose -f experiencebt-platform.yml exec api npx prisma migrate deploy
   ```
2. **Migrate registro** (si stack registro activo): migrate deploy en `registro-api` para trgm/lookup indexes.
3. **Rebuild + push** (laptop, secuencial):
   ```powershell
   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset api -Push
   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends -Push
   ```
4. **Recreate** (VPS, Traefik intacto):
   ```bash
   bash scripts/remote-recreate.sh --dry-run api manager taquilla web
   bash scripts/remote-recreate.sh api manager taquilla web
   ```
5. **Registro** (si aplica): rebuild/recreate `registro-api` + `registro-web` por gafete search/print.
6. **Smoke**: scanner ENTRY/EXIT, `/access/reports` como PROMOTER (sin gate), gafete search, willcall reprint/resend, health API.
7. **No hacer**: cutover DNS demo/panel/apex; recreate Traefik; nexara ACME; `git push --force`.

## Blockers Adam
1. `MP_ACCESS_TOKEN` + webhook + smoke checkout terror
2. DNS demo/panel siguen DO — decidir cutover aparte
3. Aprobar `-Push` + recreate real en Hetzner cuando listo

## Siguiente
1. Merge `cursor/access-multi-host`.
2. Adam migrate + rebuild/recreate.
3. Smoke access + print en terror.

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
