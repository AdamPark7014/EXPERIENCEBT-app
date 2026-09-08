# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): role landings / SurfaceResolver web

## 3 líneas
Agent 7: post-login landing por rol + bootstrap (`surface-resolver.ts`).
SUPER_ADMIN→`/dashboard`; manager→`/events` o 1 evento; SCANNER/TAQUILLA→módulo.
**No** se tocó shell / event-workspace / ui tokens / middleware.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `33141f7` — event workspace shell + dual nav.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).
- Login/`/me`/refresh org-level; permisos por evento con eventId en la request.

## Hecho en este turno

### Agent 7 — Role landings / SurfaceResolver web
- Nuevo `apps/admin/lib/surface-resolver.ts` (port web de mobile SurfaceResolver).
- Login + OAuth callback: `resolveLoginLanding` → `GET /mobile/bootstrap` cuando se pueda;
  fallback por rol/host si bootstrap falla.
- `app/page.tsx` (`/`): host default vía `hostDefaultLandingPath` (platform→`/dashboard`,
  acceso→`/access`, manager→`/events`).
- Helper fino: `apps/admin/app/login/_lib/post-login.ts`.

### Landing matrix (role → path)

| Rol / caso | Path |
|---|---|
| SUPER_ADMIN / platform operator | `/dashboard` (PlatformHome; no evento al azar) |
| ADMIN / PROMOTER / VENUE_MANAGER, N eventos | `/events` |
| Idem, 1 evento | `/events/:eventId` |
| TAQUILLA, 1 evento (`order:write`) | `/events/:eventId/taquillas` |
| TAQUILLA, N / 0 | `/events` |
| SCANNER, 1 evento (`ticket:scan`) | `/events/:eventId/accesos` |
| SCANNER, N eventos | `/events` (picker) |
| SCANNER, 0 / sin bootstrap | `/scanner` |
| Host `acceso.*` (sin eventId) | `/access` |
| Host `admin.*` en `/` | `/dashboard` |
| Host `manager.*` en `/` | `/events` |

## A medias / siguiente

- **Otros agentes en paralelo dejaron WIP sin commitear** (shell, event-workspace EN
  routes `sales`/`box-office`/`access`, ui tokens). **No los toqué.** El siguiente
  agente dueño debe `salvar` o cerrar **solo sus paths**.
- Agent 6: ES→EN redirects (`/accesos`→`/access`, `/taquillas`→`/box-office`) cuando
  las rutas EN estén estables; entonces actualizar paths en `landingPath`.
- Phase 4: permisos efectivos vía bootstrap en chrome (no solo login).
- Migración Prisma RBAC: **no aplicar en prod** hasta que Adam lo autorice.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth.
- Shell / event-workspace / ui tokens ajenos a Agent 7 (WIP paralelo).
- No `git reset --hard` / stash drop.
- No migraciones prod.
