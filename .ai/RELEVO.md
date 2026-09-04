# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/buyer-terror-p0
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-buyer-p0`

## 3 líneas
ATTACK P0 buyer path: terror sin naranja/copy Pumpkin (boletos→checkout→header→cart→tickets + términos/venues/ciudades + MP_STATEMENT). Pumpkin intacto si `brand != terror`. Rebuild imagen `web` + hard refresh para ver en prod. Sin DNS cutover.

## Hecho
- `boletos.module.scss`: remap `html[data-brand=terror]` (plata; mata `--pz-pumpkin` naranja).
- `TicketPicker` / `CartBar` / `checkout`: CTAs/errores via vars o plata; sin hard `#ff6a13` activo en terror.
- `SiteHeader`: marca desde Host/`resolveSurfaceBrandFromHost` (no empty slug→Pumpkin); CTA B/N/plata.
- Checkout fine print + términos/venues/ciudades: copy tenant-aware (Casa del Terror / ExperienceBT).
- `packages/payments` MP_STATEMENT: terror→CASA DEL TERROR; pumpkin explícito→PUMPKIN ZONE; unset→EXPERIENCEBT.
- Commits en `cursor/buyer-terror-p0` con trailer `Agente: cursor` (HEAD `812f7f8`).

## A medias / falta vs pedido original
- Apex corporativo / `admin.` — **No cutover.**
- Mercado Pago / venta real (config statement listo; falta token/deploy).
- Overlap SCSS/header con worktree `cursor/storefront-terror-ux` — revisar antes de merge a main.
- Rebuild + redeploy imagen web en Hetzner (este turno no deploya).

## Siguiente
1. Adam: rebuild web image → redeploy → verificar `https://terror.experiencebt.com.mx/boletos` (Ctrl+Shift+R).
2. Resolver overlap con storefront-ux antes de merge.
3. MP + rotar seed cuando Adam pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; main worktree dirty de otros agentes; no push salvo pedido
