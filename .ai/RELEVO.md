# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/nuevo-cliente-wizard

## 3 líneas
Backend + shared types para alta ultra-personalizada de clientes: `TenantTheme` ampliado (wordmark, accents, panel titles, featureFlags), migración backward-compatible, CRUD `/admin/platform/clients*` solo `SUPER_ADMIN`, bridge `surfaceBrandFromTheme` / `resolveSurfaceBrandWithTheme`. Sin DNS cutover ni secrets.

## Hecho
- Prisma `TenantTheme`: campos opcionales de personalización + `featureFlags` Json; migration `20260904120000_tenant_theme_personalization`.
- API platform bootstrap: `GET/POST /admin/platform/clients`, `GET/PATCH/DELETE /admin/platform/clients/:orgId` — authz **SUPER_ADMIN** + `tenant:manage`.
- `UpdateBrandingDto` / create-client DTO alineados con theme personalization; branding tenant sigue en `GET|POST|PUT /admin/branding`.
- `@boletera/shared`: `surfaceBrandFromTheme`, `resolveSurfaceBrandWithTheme`, `client-ops-kit` (checklist DNS/Traefik copy-paste, no auto-apply).
- `GET /tenant/current` y selects org/tenant proyectan theme completo (sin banking/settings).
- Seed terror documenta plantilla; UI clients restringida a SUPER_ADMIN.

## A medias / falta
- Wizard UI (`/clients/nuevo`) puede seguir iterando en paralelo — consumir PATCH/GET client + brand.
- Surfaces (manager/taquilla) aún resuelven chrome por slug preset offline; cablear fetch `/tenant/current` → `resolveSurfaceBrandWithTheme` en apps.
- Migración no aplicada en Hetzner (solo schema+SQL en repo).
- Apex/`admin.` corporativo, MP, dump DO — fuera de este turno.

## Siguiente
1. Aplicar migrate en entorno de prueba (no prod cutover).
2. Wizard: formulario completo → POST create + mostrar opsKit.
3. Admin/taquilla: opcional hydrate brand desde API theme.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik prod restart
