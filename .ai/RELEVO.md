# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — test(auth): effective permissions + RolesGuard/EventScope specs

## 3 líneas
RBAC Phase 2 sigue en Experience (API auth). Specs verdes para
`effective-permissions`, `RolesGuard` (enum + grants/revokes efectivos) y
`EventScopeGuard`. Corporativo queda atrás; no se tocó Android/iOS/FICTI.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `8b1da8f` — WIP rescue limpio (trabajo sin commitear rescatado).
- Corporativo en Hetzner estable (paleta + fotos Unsplash + páginas partidas).
- Bloqueos venta: MP token/webhook, Brevo/SMTP vacíos.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).

## Hecho en este turno

### Auth / RBAC Phase 2 (tests)
- `effective-permissions.spec.ts` — ya verde (sanitize, revokes>grants, custom role, SUPER_ADMIN).
- `roles.guard.spec.ts` — extendido: `user.permissions` (grants más allá del enum, revoke, `[]` no cae al enum, SUPER_ADMIN bypass); se conservan casos enum-fallback.
- `event-scope.guard.spec.ts` — nuevo: no scoped / sin eventId → pass; assigned → pass; unassigned → 403; SUPER_ADMIN bypass; query/body `event_id`.

### Cómo correr
```
pnpm --filter @boletera/api exec jest --config src/modules/auth/jest.config.cjs
```
(El `pnpm test -- …` raíz de `@boletera/api` no usa ts-jest; hay que pasar el config del módulo.)

### Resultado
- 3 suites / **36 tests passed**.

## A medias / siguiente (RBAC Phase 2)

- `JwtStrategy` calcula solo `organizationPermissions` — **no** aplica
  `eventPermissions` por `eventId` de la request. Grants/revokes a nivel evento
  aún no llegan a `RolesGuard`.
- `auth.service` sigue emitiendo `permissionsForRole(role)` en login/`/me` en
  varios sitios; el request path ya refresca desde BD en JWT validate, pero
  respuestas de sesión pueden mentir el mapa efectivo.
- `EventScopeGuard` existe + specs; falta confirmar en qué controllers está
  registrado (APP_GUARD o por ruta).
- Migración Prisma / tablas `AccessPolicy` / `AccessRole` / `EventAssignment`:
  **no aplicar en prod** hasta que Adam lo autorice.
- Admin UI WIP rescatado (`2ed7b39` / rescue) pendiente de retomar.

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
