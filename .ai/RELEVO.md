# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/platform-admin-panels

## 3 líneas
Admin app ahora distingue `platform_admin` (ExperienceBT negro/plata) vs `manager.{evento}` (terror/pumpkin). IA de plataforma con subdivisiones Clientes/Tenants/Temas/Dominios/Facturación/Equipo/Auditoría. Sin cutover DNS.

## Hecho
- Brand `experiencebt` en `@boletera/shared` + chrome CSS/login/shell/LogoMark.
- Nav surface-aware: `PLATFORM_NAV_GROUPS` vs `MANAGER_NAV_GROUPS`; layout usa `PlatformShell`.
- Rutas nuevas: `/tenants`, `/themes`, `/domains`, `/billing`, `/team`; `/dashboard` → PlatformHome en platform.
- Live: clients/tenants/themes/domains vía `GET /admin/platform/clients`. Stubs: billing SaaS, team ops.
- Compose: labels `admin-preview` documentadas y **comentadas** (ACME seguro). `NEXT_PUBLIC_ADMIN_SURFACE=platform` para local.

## A medias / falta
- DNS A `admin-preview…` → Hetzner (Adam) antes de descomentar Traefik labels.
- Cutover `admin.` / apex (fase 9) — **no tocar**.
- API roster platform team + catálogo facturación SaaS.
- Auditoría aún scoped a org de sesión (no global cross-tenant).

## Siguiente
1. Preview local: `NEXT_PUBLIC_ADMIN_SURFACE=platform` + rebuild admin.
2. Adam: A record admin-preview → descomentar labels compose.
3. No merge a main hasta revisar best-of-n / merge notes.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; manager.terror brand (sigue terror)
