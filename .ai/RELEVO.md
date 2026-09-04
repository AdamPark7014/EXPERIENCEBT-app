# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge nuevo-cliente-wizard)

## 3 líneas
Merges en main casi completos. Quedan event-personalize + surface-brand-hydrate. Wizard alta + theme CRUD en main.

## Hecho
- MP, buyer-ff6a13, deploy-iter, ia-panels, platform-admin, manager-ui, nuevo-cliente-wizard.
- surfaceBrandFromTheme + PLATFORM_EVENT_ROOT .com.mx + RESERVED_SLUGS.

## A medias
- Por mergear: event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merges restantes WIP.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/event-personalize
- **Worktree:** `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-event-personalize`

## 3 líneas
WIP event personalization: TenantTheme ultra-fields + branding UI presets (B/N/plata, terror, concert), CreateEventModal, platform clients/events API. Commiteado para no perderlo. No merge a main aún; overlap posible con `cursor/nuevo-cliente-wizard` (migración 120000 vs 130000).

## Hecho
- Schema `TenantTheme`: accentColor, displayName, wordmark, dataBrand, heroMode, eventTemplate, featureFlags, etc.
- Migration `20260904130000_tenant_theme_personalization` (+ client generated).
- Shared `brand-presets.ts` + `event-templates.ts`; surface-brand theme helpers.
- Admin branding page/previews/utils; clients/events UI; CreateEventModal.
- API admin/event-management/tenant DTOs + theme personalization fields.

## A medias / falta
- Smoke UI branding + create event end-to-end.
- Resolver overlap migración con `nuevo-cliente-wizard` (120000) antes de merge.
- Hydrate surfaces desde DB (`cursor/surface-brand-hydrate`).
- Apex/`admin.` cutover, MP, dump DO — **no cutover**.

## Siguiente
1. Diff migraciones 120000 vs 130000; unificar antes de merge.
2. Smoke admin branding + CreateEventModal.
3. Merge solo cuando Adam coordine con nuevo-cliente + hydrate.
>>>>>>> cursor/event-personalize

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
