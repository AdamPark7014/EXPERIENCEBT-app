# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): event workspace shell + dual nav

## 3 líneas
Phase 3 start: Event Workspace en admin web con rutas anidadas
`/events/[eventId]/*`, dual nav (global ↔ evento), switcher y migas
Experience / Eventos / {título}. No se tocó API auth.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `1db872c` — JwtStrategy event-scoped effective permissions.
- Corporativo en Hetzner estable; bloqueos venta MP/Brevo.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).
- Login/`/me`/refresh siguen org-level; permisos por evento solo con eventId en la request.

## Hecho en este turno

### Admin — Event Workspace shell (Phase 3 start)
- Renombrado `events/[id]` → `events/[eventId]`; hub tabulado vive en `/events/[eventId]/hub`.
- Layout + contexto: `EventWorkspaceProvider`, subnav, EventSwitcher (`GET /admin/events`).
- Dual nav: `ShellSidebar` cambia a nav de evento dentro del workspace; “← Volver a plataforma”.
- Migas: `Experience / Eventos / {title} / …` (`routes.ts` + `ShellTopbar` con nombres de evento).
- Overview real vía `GET /events/manage/:id/hub` (título, status, fechas, KPIs de inventario).
- Secciones:
  - `/ventas` → `GET /admin/orders` filtrado por slug/título
  - `/taquillas` → `GET /channels/:id/health` + canales del hub
  - `/accesos` → `GET /access/scans?eventId=`
  - `/usuarios` → EmptyState honesto (falta cliente web `/mobile/team`)
  - `/pagina-publica` → iframe storefront desde `/admin/branding`
  - `/configuracion` → publicar inventario + atajos al hub
- Listado de eventos y links existentes siguen apuntando a `/events/:id` (entra al overview).
- **No se tocó** `apps/api` auth ni hosts manager/acceso/terror.

## A medias / siguiente (Phase 3–4)

- Filtrado de órdenes por `eventId` en API (hoy es client-side por slug/título).
- UI de usuarios/asignaciones por evento (`/mobile/team`).
- URL pública por evento (hoy es storefront del tenant).
- Phase 4: pulir dual sidebar / permisos efectivos vía bootstrap.
- Migración Prisma RBAC: **no aplicar en prod** hasta que Adam lo autorice.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth (otro agente puede estar en `request-event-id*`).
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.
