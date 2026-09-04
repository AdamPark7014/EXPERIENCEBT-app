# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/nuevo-cliente-wizard

## 3 líneas
`POST /admin/platform/clients` ya provisiona tenant operable (tema + owner/cajero con temp password una vez + venue/series + slots opcionales) y devuelve reporte DNS/Traefik/CORS. Wizard `/clients/nuevo` ampliado. Sin Traefik restart ni apex cutover.

## Hecho
- `createPlatformClient`: owner PROMOTER + cashiers TAQUILLA (temp password + `mustChangePassword` via reset token 7d), venue skeleton, EventSeries DRAFT, N slot stubs opcionales (offer General, sin tickets), PosTerminal stubs si hay cajeros.
- Respuesta: `provisioning` (hosts `.com.mx`, nextSteps, corsNote, seedTemplate params) + `opsKit` + users/cashiers/slotStubs.
- Shared `buildClientOpsKit`: corsNote + nextSteps.
- Admin wizard: checkboxes cajero/shell, cupo/precio/slots; muestra temp passwords, CORS, seed template.
- Docs en `seed-terror.ts`: parámetros a clonar (no correr en otros slugs).
- Theme personalization / brandFromTheme / platform client GET-PATCH-DELETE (WIP paralelo rescatado en la misma rama).

## A medias / falta
- Apex corporativo / `admin.` plataforma — **no cutover**.
- Mercado Pago / venta real.
- Seed parametrizado genérico (sigue hardcode terror; alta usa slot stubs + hint).
- Auth UI aún no obliga cambio de password más allá del reset token.
- Rebuild API limpia en VPS; rotar credenciales seed terror.

## Siguiente
1. Probar alta: `POST /api/admin/platform/clients` (ADMIN/SUPER_ADMIN + `tenant:manage`) con body de ejemplo en el mensaje de cierre.
2. Adam: DNS A → Hetzner + CORS_ORIGIN + labels Traefik staging (sin reiniciar Traefik global).
3. MP + cutover corporativo solo cuando Adam lo pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global
