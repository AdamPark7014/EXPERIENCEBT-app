# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): Cmd-K EVENT ranking + breadcrumbs hub title

## 3 líneas
Agent 8: Cmd-K prioriza módulos EVENT MODE, keywords ES+EN, título real
desde hub; migas prefieren hub sobre lista `/admin/events`. Sin eventos fake;
loading/empty/error honestos en la paleta.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `17857c4` — EN event workspace + design density tokens (Agents 2+4).
- Shell GLOBAL↔EVENT: `5272b07`.
- Landings: `31c2d63`. Workspace v1: `33141f7`.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno (Agent 8 — Cmd-K / breadcrumbs ONLY)

- `event-cmd-keywords.ts`: keywords ES+EN por módulo + labels ES Cmd-K.
- `ShellCommandPalette`: grupo Evento primero; descriptions con título hub;
  estados loading/error/empty + retry; evento actual pinneado en lista.
- `use-shell-breadcrumbs`: título desde `useEventHub` (cache workspace) antes
  que lista org.
- `routes.ts`: crumb `overview` → «Resumen».

## A medias / siguiente

- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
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
