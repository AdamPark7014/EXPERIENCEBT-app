# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — fix(auth): resolve eventId from X-Event-Id header

## 3 líneas
`resolveRequestEventId` ahora también lee `x-event-id` / `X-Event-Id`.
Orden: params → query → header → body (URL gana). EventScopeGuard y
JwtStrategy lo heredan sin cambios de wiring.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `1db872c` — JwtStrategy event-scoped effective permissions.
- Corporativo en Hetzner estable; bloqueos venta MP/Brevo.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).

## Hecho en este turno

### Auth — header X-Event-Id
- `request-event-id.ts` — `pickEventIdFromHeaders`; orden documentado
  **params → query → header → body**. Header case-insensitive + array Express.
- Specs: `request-event-id.spec` (header + prioridad); `event-scope.guard.spec`
  (403 scoped + foreign eventId vía header).

### Cómo correr
```
pnpm --filter @boletera/api exec jest --config src/modules/auth/jest.config.cjs
```

### Resultado
- 4 suites / **44 tests passed**.

## A medias / siguiente (RBAC Phase 2)

- Login/`/me`/refresh siguen siendo **org-level** (no hay eventId en esos endpoints). Permisos por evento solo en requests autenticadas con eventId.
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
