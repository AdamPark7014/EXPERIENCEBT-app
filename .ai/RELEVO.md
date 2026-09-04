# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge event-personalize)

## 3 líneas
Merges fuertes casi listos. event-personalize (TenantTheme ultra-fields) en main; falta surface-brand-hydrate.

## Hecho
- MP, buyer-ff6a13, deploy, ia-panels, platform-admin, manager-ui, nuevo-cliente, event-personalize.
- Wizard + RESERVED_SLUGS + heroMode/eventTemplate + B/N/plata experiencebt default.

## A medias
- Por mergear: surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merge surface-brand-hydrate.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/surface-brand-hydrate
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-surface-brand-hydrate`

## 3 líneas
Hydrate surface brand desde `GET /tenant/current`: shared helpers + admin/taquilla `useSurfaceBrand` cableados; storefront `apps/web/lib/surface-brand.ts` listo pero aún no consumido por SiteHeader/layout. Base = nuevo-cliente-wizard. Sin DNS cutover.

## Hecho
- Shared: `themeBrandInputFromTenantCurrent`, `resolveSurfaceBrandFromTenantCurrent`, `fetchTenantCurrentBrandPayload`, `hydrateSurfaceBrandFromTenantApi`.
- Admin + taquilla: Host slug presets → hydrate API con `x-forwarded-host`.
- Web: hook `apps/web/lib/surface-brand.ts` (orphan hasta cablear layout/header).

## A medias / falta
- Cablear web SiteHeader/layout a `useSurfaceBrand` (hoy sigue `event.brand` de catalog).
- Migración TenantTheme no aplicada en Hetzner.
- Apex/`admin.` corporativo, MP, dump DO — **no cutover**.

## Siguiente
1. Wire web chrome al hook (client header / data-brand).
2. Smoke manager.terror + taquilla tras migrate+API con theme row.
3. Merge con event-personalize / nuevo-cliente cuando Adam coordine.
>>>>>>> cursor/surface-brand-hydrate

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
