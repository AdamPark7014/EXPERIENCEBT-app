# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/demo-access-hub

## 3 líneas
Panel organizador DEMO con mapa de subdivisiones: hub **Control de accesos** (Escáner / Zonas / Validaciones / Dispositivos) junto a Operación/Ventas. Brand `demo` (FICTI) B/N/plata distinto de terror. Sin cutover DNS demo/panel.

## Hecho
- Nav grupo `access` + hub `/access` (patrón `SubdivisionHub` / ia-panels).
- Stubs `/zones`, `/validaciones`, `/dispositivos`; Escáner sigue en `/scanner`.
- `SURFACE_BRAND_DEMO` + resolución slug `demo` / hosts legacy_demo|legacy_panel.
- Conflict markers de merge ia-panels resueltos en surface-brand, nav-config, shell/login SCSS.
- Theme keys por brand (demo / experiencebt / terror / pumpkin).

## A medias
- CRUD zonas / dispositivos reales (siblings access-zones / access-devices).
- Merge de esta rama + ia-panels restantes a main.
- Adam: MP tokens + webhook.

## Siguiente
1. Smoke manager.demo (Host spoof): brand FICTI Demo + nav Control de accesos.
2. Merge `cursor/demo-access-hub` → main cuando Adam apruebe.
3. No DNS cutover apex/admin/demo/panel.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
