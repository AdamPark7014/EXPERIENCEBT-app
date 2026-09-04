# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/nuevo-cliente-wizard (worktree `EXPERIENCEBT-app-nuevo-cliente`)

## 3 líneas
Backend + shared para alta ultra-personalizada: `TenantTheme` ampliado (wordmark, accents, panel titles, logos, `featureFlags`), migración nullable, CRUD `/admin/platform/clients*` **solo SUPER_ADMIN**, bridge `surfaceBrandFromTheme` / `resolveSurfaceBrandWithTheme`. Create también provisiona shell/invite/opsKit. Sin DNS cutover.

## Hecho
- Prisma `TenantTheme` + migration `20260904120000_tenant_theme_personalization` (ADD COLUMN IF NOT EXISTS).
- Platform CRUD: `GET/POST /admin/platform/clients`, `GET/PATCH/DELETE /admin/platform/clients/:orgId` — `@Roles('SUPER_ADMIN')` + `tenant:manage`.
- Branding tenant: `GET|POST|PUT /admin/branding` (ADMIN/SUPER_ADMIN, org-scoped) con mismos campos de theme.
- Shared: `surfaceBrandFromTheme`, `resolveSurfaceBrandWithTheme`, `buildClientOpsKit` (DNS/Traefik copy-paste).
- `GET /tenant/current` + selects proyectan theme completo (sin banking/settings).
- Create client: tema + invite stub + venue/series/slots opcionales + opsKit (rama wizard).

## A medias / falta
- Surfaces aún usan presets por slug offline; falta hydrate con `/tenant/current` → `resolveSurfaceBrandWithTheme`.
- Migración no aplicada en Hetzner.
- Apex/`admin.` corporativo, MP, dump DO — fuera de alcance.
- Auth UI: temp password / must-change sigue vía reset token.

## Siguiente
1. Migrar DB de prueba; smoke `POST /admin/platform/clients` como SUPER_ADMIN.
2. Wizard UI consumir GET/PATCH client + brand.
3. Cablear brand DB en manager/taquilla cuando Adam lo pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
