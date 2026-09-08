# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): deepen event workspace modules

## 3 líneas
Agent 5: módulos EVENT (sales→settings) con gramática enterprise — tablas/filtros
reales, estados loading/empty/error+retry, sin KPIs inventados. Sales anida
detalle de orden con back al evento; users cablea GET /mobile/team?eventId=.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `c8d212b` — Cmd-K EVENT ranking + breadcrumbs hub title (Agent 8).
- Shell GLOBAL↔EVENT, landings, workspace EN, density tokens.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno (Agent 5 — module bodies ONLY)

- Shared: `components/event-workspace/modules/*` (skeleton, error retry, SCSS).
- `useOrders` ahora manda `limit`/`cursor` al API; `useMobileTeam` → `/mobile/team`.
- **sales**: FilterBar + paginación cliente; fila → `/sales/orders/:id` con volver.
- **access**: densidad, filtros resultado/dirección, tope 50/100/200.
- **users**: lista real `/mobile/team?eventId=` o empty/error honestos + `/staff`.
- **settings**: anclas GENERAL / VENTAS / OPERACIÓN / PUBLICACIÓN (campos hub).
- **public-page**: chrome tipo frame (URL bar) sin salir del shell.
- **box-office / channels / analytics**: retry, search, tablas densas; KPIs solo API.

## A medias / siguiente

- Filtrado órdenes por `eventId` en API (list select aún sin `event.id`).
- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
- Migración RBAC prod pendiente de Adam.
- Alta/edición team por evento en web (hoy listado + Personal org).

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
