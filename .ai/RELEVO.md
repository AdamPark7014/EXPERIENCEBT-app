# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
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

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
