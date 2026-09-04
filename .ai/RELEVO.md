# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Admin terror “vacío” = login con email `.com.mx` contra users seeded en `.com`. Parche live: emails → `.com.mx`, `salesStartAt` abierto, URLs PUBLIC_* en `.env`. Seed endurecido. MP tokens siguen vacíos.

## Hecho (este turno)

### Root cause
- **No existe** `admin.terror.experiencebt.com.mx` (NXDOMAIN). El admin del evento es **`manager.terror.experiencebt.com.mx`** (imagen `apps/admin` / contenedor `manager`).
- `admin.experiencebt.com.mx` = plataforma (aún DO / cert mismatch) — **sin cutover**.
- Live DB tenía `admin@terror.experiencebt.com` / `taquilla@…com` (seed pre-cutover). UI/docs/placeholder usan **`.com.mx`** → login 401 → panel “vacío”.
- Eventos **sí** estaban (44 turnos terror-2026). Storefront y discovery OK. `salesStartAt` era 2026-09-15 → `ANNOUNCED` / `canPurchase:false` (hoy 2026-09-04).

### Fixes live (Hetzner `5.78.215.109`)
1. SQL: emails → `@terror.experiencebt.com.mx`; org email; `salesStartAt` + offer `startDate` → 2026-09-01 (44 events).
2. `/opt/experiencebt/.env`: `PUBLIC_*` / `API_PUBLIC_URL` de hosts inventados `.com` → `.com.mx` + `PUBLIC_ADMIN_URL` → `manager.terror…` (backup `.env.bak.*`).
3. `docker compose … up -d --force-recreate --no-deps api` para cargar env.

### Repo
- `packages/database/scripts/seed-terror.ts`: migrate legacy `.com` emails; `SALES_START` 2026-09-01; TenantTheme core + personalization best-effort (live schema sin cols nuevas).
- `docs/CHECKLIST-VENTA-TERROR.md`: email canónico + aclaración manager vs admin.terror.

### Smoke post-fix
- Login `admin@terror.experiencebt.com.mx` / `Terror.2026` → OK; `GET /admin/events` → turnos LIVE.
- Discovery: `sale.state=ON_SALE`, `canPurchase=true`.
- HTTPS 200: storefront, manager, taquilla. `admin.terror…` no resuelve (esperado).

## A medias / blockers
- **`MP_ACCESS_TOKEN` / `MP_WEBHOOK_SECRET` vacíos** en `.env` → `/boletos` sigue aviso “venta en línea…”, health puede reportar Banorte fallback; taquilla efectivo/tarjeta OK. Adam debe pegar tokens MP.
- Migraciones theme personalization + access/email (turno anterior) **aún no** en live DB/imagen completa.
- Deploy imágenes (`-Push` + recreate frontends/manager/taquilla/web) **aún pendiente** para features access/email de hoy — este turno solo recreate `api` por env.
- DNS apex/admin/demo/panel → DO **sin cutover**.
- Credenciales seed **rotar** (`Terror.2026` / PIN 4826).

## Siguiente
1. Adam: login manager con `admin@terror.experiencebt.com.mx` / `Terror.2026` → Eventos / dashboard.
2. Pegar `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET` → recreate api → smoke checkout.
3. Cuando apruebe: `-Push` api+frontends + migrate + recreate (ver checklist turno anterior).

## No tocar
apex/admin/demo/panel DNS cutover; EVENTO-ELISA; nexara ACME; `git reset --hard` / `clean` / `stash drop`
