# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — fix(auth): JwtStrategy event-scoped effective permissions

## 3 líneas
RBAC Phase 2: JwtStrategy ya aplica `eventPermissions` cuando la request
trae `eventId` (misma resolución que EventScopeGuard). Login/`/me`/refresh
emiten permisos org efectivos, no solo el mapa del enum.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `e37113d` — specs effective-permissions + RolesGuard + EventScope.
- Corporativo en Hetzner estable; bloqueos venta MP/Brevo.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).

## Hecho en este turno

### Auth / RBAC Phase 2 (JwtStrategy + session payload)
- `request-event-id.ts` — `pickEventId` / `resolveRequestEventId` (params → query → body; `eventId`|`event_id`). EventScopeGuard lo reutiliza.
- `resolveEffectivePermissions(...)` — helper puro: sin eventId → org; con eventId → org + EventAssignment grants/revokes. SUPER_ADMIN intacto.
- `jwt.strategy.ts` — si hay eventId, carga assignment y setea `request.user.permissions` vía el helper (RolesGuard ya consume eso).
- `auth.service.ts` — login / oauth / me / refresh usan `organizationPermissions` (política + rol personalizado), no `permissionsForRole` solo.

### Cómo correr
```
pnpm --filter @boletera/api exec jest --config src/modules/auth/jest.config.cjs
```

### Resultado
- 4 suites / **42 tests passed**.

## A medias / siguiente (RBAC Phase 2)

- Login/`/me`/refresh siguen siendo **org-level** (no hay eventId en esos endpoints). Permisos por evento solo en requests autenticadas con eventId.
- No hay header `x-event-id` (ni EventScopeGuard ni JwtStrategy lo leen). Si el cliente nativo lo necesita, hay que añadirlo en `request-event-id.ts`.
- JWT firmado en login aún embebe el snapshot org; el source of truth por request sigue siendo JwtStrategy validate (BD fresca).
- Migración Prisma / tablas AccessPolicy / AccessRole / EventAssignment: **no aplicar en prod** hasta que Adam lo autorice.
- Admin UI WIP rescatado pendiente de retomar.

## No tocar

- Android / iOS.
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.
