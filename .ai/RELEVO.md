# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — docs: Experience web IA audit GLOBAL vs EVENT

## 3 líneas
Auditoría IA de `apps/admin` (solo docs): GLOBAL vs EVENT, route map,
tabla de clasificación, plan Agents 2–9 con file locks. Sin cambios de código.

## Qué dejó el turno anterior y sigue en pie

- HEAD auth: `resolveRequestEventId` lee `X-Event-Id`; JwtStrategy event-scoped.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.
- SUPER_ADMIN `admin@experiencebt.com.mx`; ops/acceso terror vía `create-event-user.cjs`.
- Migración prod RBAC **no aplicada** (a propósito).

## Hecho en este turno

### Docs — Web IA
- Creado `docs/EXPERIENCE-WEB-IA.md` (Agent 1 UX Architect).
- Puntero corto en `docs/EXPERIENCE-MASTER-PLAN.md` §2.5.

### Dirty admin (NO tocado)
Al arrancar había WIP Event Workspace sin commit (`[eventId]`, layout,
ventas/taquillas/accesos/…, `components/event-workspace/`). **No salvar /
no editar** — otro agente puede estar escribiendo. Quien retome Agent 4
debe `salvar` o commit de ese WIP antes de renombrar ES→EN.

## A medias / siguiente

- Agents 2–9 según file locks en EXPERIENCE-WEB-IA.md §7.
- Canon URL EVENT: EN (`sales`, `box-office`, `access`, …); WIP ES = aliases.
- Login/`/me` siguen org-level; perms por evento solo con eventId en request.
- Migración Prisma RBAC: no aplicar en prod hasta luz verde Adam.

## No tocar

- Android / iOS / FICTI / corporativo (salvo pedido).
- `apps/admin` Event Workspace dirty paths (salvo Agent 4 dueño).
- No `git reset --hard` / stash drop.
- No migraciones prod.
