# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge manager-ui-polish)

## 3 líneas
Merges en main: MP + buyer + deploy + ia-panels + platform-admin + manager-ui-polish. Siguen nuevo-cliente / personalize / hydrate.

## Hecho
- PLATFORM_NAV vs MANAGER_NAV; hubs; B/N/plata; settings hub MP-honest; payment IPN richer.
- Buyer path sin #ff6a13 (kept ours on boletos/cart/ticketpicker).

## A medias
- Por mergear: nuevo-cliente-wizard, event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merges restantes.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/nuevo-cliente-wizard

## 3 líneas
`POST /admin/platform/clients` (SUPER_ADMIN) provisiona tenant operable: tema personalizado + owner/cajero (temp password una vez) + venue/series + slots opcionales + reporte DNS/Traefik/CORS. Wizard `/clients/nuevo`. Sin Traefik restart ni apex cutover.

## Hecho
- `createPlatformClient`: owner PROMOTER + cashiers TAQUILLA (temp password + force reset token 7d), venue skeleton, EventSeries DRAFT, N slot stubs (offer General, sin tickets), PosTerminal stubs si hay cajeros.
- Respuesta: `provisioning` (hosts `.com.mx`, nextSteps, corsNote, seedTemplate) + `opsKit` + users/cashiers/slotStubs.
- Platform CRUD: `GET/POST/PATCH/DELETE /admin/platform/clients*` — `@Roles('SUPER_ADMIN')` + `tenant:manage`.
- `TenantTheme` personalization + migration `20260904120000_tenant_theme_personalization`; `surfaceBrandFromTheme` / `resolveSurfaceBrandWithTheme`.
- Shared `buildClientOpsKit`: corsNote + nextSteps (copy-paste; no auto DNS/Traefik).
- Wizard: cajero/shell/slots; muestra temp passwords, CORS, seed template.
- `seed-terror.ts`: documenta params a clonar (no correr en otros slugs).

## A medias / falta
- Surfaces aún presets por slug; hydrate con `/tenant/current` → brand DB.
- Migración no aplicada en Hetzner.
- Seed genérico parametrizado (sigue hardcode terror).
- Apex/`admin.` corporativo, MP, dump DO — **no cutover**.
- Auth UI no fuerza cambio de password más allá del reset token.

## Siguiente
1. Smoke `POST /admin/platform/clients` como SUPER_ADMIN (body en mensaje de cierre del turno).
2. Adam: DNS A → Hetzner + CORS_ORIGIN + labels Traefik staging (sin reiniciar Traefik global).
3. Cablear brand DB en manager/taquilla cuando Adam lo pida.
>>>>>>> cursor/nuevo-cliente-wizard

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
