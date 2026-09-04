# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge deploy-build-iter)

## 3 líneas
Merges MP + buyer-ff6a13 + deploy-iter en main. Hosts README en .com.mx + admin-preview. Siguen ia-panels / platform-admin / manager-ui / nuevo-cliente.

## Hecho
- `mp-checkout-terror`, `buyer-terror-ff6a13`, `deploy-build-iter` (scripts rebuild/push/recreate + DEPLOY-ITERATE).
- Ya: design-tokens, manager/taquilla terror, buyer-p0, storefront-ux, domain-align, corporate-landing.

## A medias
- Por mergear: ia-panels-hubs, platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard.
- Skip WIP: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merges restantes.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/ia-panels-hubs

## 3 líneas
IA de paneles: nav por superficie (admin.* = plataforma EXPERIENCEBT; manager.{slug} = organizador Casa del Terror). Hubs reales `/platform` `/operation` `/sales` `/team` `/settings`. Layout admin usa `PlatformShell` canónico (sin nav duplicado).

## Hecho
- `nav-config`: grupos con `surfaces` + `hubHref`; `navGroupsForSurface`; Clientes solo en `platform_admin`.
- Hubs overview: `SubdivisionHub` + páginas nuevas; Ventas enlaza taquilla externa.
- Branding plataforma: `SURFACE_BRAND_PLATFORM` / `data-brand=platform` B/N/plata; terror manager intacto.
- Shell sidebar: label de grupo → hub; logo home por superficie; command palette filtrado.
- `/` y login redirigen a `/platform` o `/dashboard` según Host.

## A medias / falta vs pedido original
- Apex corporativo EXPERIENCEBT — sigue Flask en DO. **No cutover.**
- `admin.` en prod sigue DO hasta cutover; esta rama lista el panel IA.
- Mercado Pago / venta real.
- Dump gafetes DO; rebuild API limpia; rotar credenciales seed.

## Siguiente
1. Smoke en manager.terror: hubs Operación/Ventas/Equipo/Config + sin ítem Clientes.
2. Smoke admin (local Host spoof o cuando haya admin.*): hub Plataforma + Clientes, brand EXPERIENCEBT.
3. Merge `cursor/ia-panels-hubs` → main cuando Adam apruebe.
4. MP + cutover corporativo/admin solo con pedido explícito.
>>>>>>> cursor/ia-panels-hubs

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
