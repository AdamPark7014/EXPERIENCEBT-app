# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): EN event workspace + design density tokens

## 3 líneas
Cierre multiagente web IA: Agent 2 (tokens densos + PageHeader) y Agent 4
(rutas EN canónicas + redirects ES + EventHeader). Shell GLOBAL/EVENT y
landings ya en commits previos (`5272b07`, `31c2d63`, workspace v1 `33141f7`).

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `5272b07` — shell GLOBAL vs EVENT MODE nav.
- Landings: `31c2d63` — role landings via SurfaceResolver.
- Workspace v1 ES: `33141f7` — event workspace shell + dual nav.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno (Agent 2 + Agent 4 — commit conjunto)

### Agent 2 — design density tokens
- `packages/ui` tokens / theme / brands / `_variables.scss` + export en `index.ts`.
- `PageHeader.module.scss` densidad.
- `apps/admin/app/globals.scss` aliases de tokens admin.

### Agent 4 — EN event workspace
- Rutas canónicas EN bajo `events/[eventId]/{sales,box-office,access,channels,users,analytics,public-page,settings}`.
- Páginas ES → redirect/thin wrappers hacia EN.
- `event-nav.ts` alineado con segmentos EN; `EventHeader`; layout/workspace SCSS/index.

### Ya committed (no rehacer)
- Shell GLOBAL↔EVENT: `5272b07`
- Landings por rol: `31c2d63`
- Workspace shell v1 (paths ES): `33141f7`

## A medias / siguiente

- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
- Agent 8: cmd-k ranking, keywords profundas, título de evento en crumbs.
- Filtrado órdenes por `eventId` en API; UI team evento; migración RBAC prod
  pendiente de Adam.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.
