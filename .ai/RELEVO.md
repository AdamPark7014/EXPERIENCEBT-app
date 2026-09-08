# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(admin): shell GLOBAL vs EVENT MODE

## 3 líneas
Agent 3 (App Shell): sidebar GLOBAL↔EVENT, chip de modo, switcher +
«← Todos los eventos», nav por dominios (Operación/Gestión/Configuración)
con URLs EN canónicas, migas + stubs cmd-k. Hosts platform/manager/acceso intactos.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `33141f7` — event workspace shell + dual nav (ES paths).
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno (Agent 3 — App Shell ONLY)

### Shell GLOBAL vs EVENT MODE
- `event-mode-nav.ts`: grupos Operación / Gestión / Configuración; segmentos EN
  (`sales`, `box-office`, `access`, `channels`, `users`, `analytics`,
  `public-page`, `settings`) + aliases ES para active-state.
- `ShellSidebar`: swap de nav por modo; chip Global/Evento; contexto con
  `EventSwitcher` (consume event-workspace) + «← Todos los eventos».
  Host `acceso.*` **no** entra a EVENT MODE (jail preservada).
- `shell.module.scss`: estilos `sidebarEventMode`, `modeChip`, `eventContext`,
  `backToEvents` (sin tocar tokens Agent 2).
- `useShellBreadcrumbs` + `routes.ts`: Experience / Eventos / {título} / módulo
  (labels EN/ES bajo evento).
- `ShellCommandPalette`: stubs grupo «Evento» con hrefs EN; Agent 8 debe pulir.
- `PlatformShell`: `data-shell-mode=global|event`.
- **No se tocó** `events/[eventId]/**`, `event-workspace/**` (Agent 4),
  middleware (Agent 6), ni `packages/ui` tokens (Agent 2).

## A medias / siguiente

- **Disco paralelo dirty (NO es de este turno):** Agent 2 (`packages/ui`,
  `globals.scss`) y Agent 4 (EN folders bajo `events/[eventId]/{sales,…}`,
  cambios a `event-workspace/**` y páginas ES). **No mezclar en este commit.**
- Agent 4: terminar rutas EN + redirects ES; alinear `event-nav.ts` con shell EN.
- Agent 6: 301 ES→EN; no romper `acceso.*`.
- Agent 8: cmd-k ranking, keywords profundas, título de evento en crumbs sin
  depender solo de lista `/admin/events`.
- Filtrado órdenes por `eventId` en API; UI team evento; migración RBAC prod
  pendiente de Adam.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth.
- WIP paralelo Agent 2 / Agent 4 en disco — no `git add -A` ni `salvar` que
  los meta en un commit ajeno.
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.
