# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — fix(admin): redirect ES event workspace paths to EN canon

## 3 líneas
Agent 6 (Routing): middleware 301 ES→EN bajo `/events/:eventId/*`. Flat
`/access` (jail acceso.*) y `/orders` sin nest-redirect. Shell/pages intactos.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `17857c4` — EN event workspace + design density tokens (Agents 2+4).
- Shell GLOBAL↔EVENT: `5272b07`.
- Landings por rol: `31c2d63`.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno (Agent 6 — Routing ONLY)

### Middleware ES→EN 301
- `apps/admin/lib/event-route-aliases.ts`: mapa + `resolveEventWorkspaceEsAlias`.
- `apps/admin/middleware.ts`: 301 tras legacy access redirects; **no** toca flat
  `/access`, `/scanner`, `/orders`.
- Tabla:
  - `…/ventas` → `…/sales`
  - `…/taquillas` → `…/box-office`
  - `…/accesos` → `…/access` (+ subpaths)
  - `…/usuarios` → `…/users`
  - `…/pagina-publica` → `…/public-page`
  - `…/configuracion` → `…/settings`
- Páginas ES con `permanentRedirect` (Agent 4) siguen como backup SSR.
- Flat `/orders` (y demás GLOBAL) **permanecen** hasta conocer `eventId`.

### No tocado
- Shell, event pages, packages/ui, acceso jail allowlist, PROMOTER rules.

## A medias / siguiente

- Agent 8: cmd-k ranking, keywords profundas, título de evento en crumbs.
  **Disco:** `apps/admin/components/shell/event-cmd-keywords.ts` untracked
  (no incluido en este commit — Agent 6 usó add selectivo, no `cerrar` add -A).
- Agent 5/9: bodies event-scoped + QA hosts cuando toque.
- Filtrado órdenes por `eventId` en API; UI team evento; migración RBAC prod
  pendiente de Adam.
- Flat→nested cuando eventId conocido (opcional; no hecho aquí).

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
