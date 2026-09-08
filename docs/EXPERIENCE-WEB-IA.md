# EXPERIENCE WEB — Information Architecture Audit

**Fecha:** 2026-09-08 · **Agente:** cursor (Agent 1 — UX Architect) · **Alcance:** `apps/admin` solo (read-only)  
**Fuente de verdad:** disco + rutas Next bajo `apps/admin/app/**`  
**Prompt objetivo:** GLOBAL vs EVENT, Event Workspace, dual nav, jerarquía URL  
**Relacionado:** [`EXPERIENCE-MASTER-PLAN.md`](./EXPERIENCE-MASTER-PLAN.md) §2.3 / §2.5

> **Dirty al auditar:** había WIP sin commit en Event Workspace (`[id]` → `[eventId]`, layout, `ventas|taquillas|accesos|usuarios|…`, `components/event-workspace/`). **No se tocó ni se salvó.** Otro agente puede estar escribiendo admin.

---

## 0. Veredicto en una página

La admin web hoy es un **panel flat por host** (platform / manager / acceso), no un **SO de eventos** con GLOBAL + EVENT MODE.

| Dimensión | Hoy | Objetivo |
|---|---|---|
| Separación GLOBAL / EVENT | 3 sidebars por **HostSurface**, mismos paths planos (`/orders`, `/scanner`) | Un chrome con modo GLOBAL vs modo EVENT scoped a `/events/:eventId/...` |
| Event Workspace | **WIP en disco** bajo `/events/[eventId]` (ES) + hub legacy | `/events/:eventId/{sales,box-office,access,…}` (EN del prompt) |
| Dual nav | Sidebar host + subnav evento (WIP); **no** swap GLOBAL↔EVENT en shell | Sidebar GLOBAL **o** EVENT; switcher + “volver a plataforma” |
| URL hierarchy | Módulos en raíz; evento es detalle/hub | Evento es contenedor de módulos |
| Role landings | Host + rol (SCANNER→`/scanner`); no “1 evento → oficio” | SurfaceResolver-like: plataforma / hub / oficio directo |

---

## 1. Current route map

Convención: `(platform)` es route group (no aparece en URL).  
`file` → **URL**.

### Auth / root / embed

| File | URL |
|---|---|
| `app/page.tsx` | `/` → redirect a `homeHrefForSurface` (`/dashboard` o `/access`) |
| `app/login/page.tsx` | `/login` |
| `app/login/forgot/page.tsx` | `/login/forgot` |
| `app/login/reset/page.tsx` | `/login/reset` |
| `app/login/oauth/callback/page.tsx` | `/login/oauth/callback` |
| `app/embed/login/page.tsx` | `/embed/login` |
| `app/embed/access/page.tsx` | `/embed/access` |
| `app/manifest.json/route.ts` | `/manifest.json` |
| `app/favicon.ico/route.ts` | `/favicon.ico` |
| `app/icon-192.png/route.ts` | `/icon-192.png` |
| `app/icon-512.png/route.ts` | `/icon-512.png` |
| `app/robots.ts` | `/robots.txt` |

### Platform shell — GLOBAL / organizer flats

| File | URL |
|---|---|
| `(platform)/dashboard/page.tsx` | `/dashboard` |
| `(platform)/operation/page.tsx` | `/operation` |
| `(platform)/platform/page.tsx` | `/platform` |
| `(platform)/clients/page.tsx` | `/clients` |
| `(platform)/clients/nuevo/page.tsx` | `/clients/nuevo` |
| `(platform)/tenants/page.tsx` | `/tenants` |
| `(platform)/themes/page.tsx` | `/themes` |
| `(platform)/domains/page.tsx` | `/domains` |
| `(platform)/billing/page.tsx` | `/billing` |
| `(platform)/events/page.tsx` | `/events` |
| `(platform)/events/nuevo/page.tsx` | `/events/nuevo` |
| `(platform)/orders/page.tsx` | `/orders` |
| `(platform)/orders/[id]/page.tsx` | `/orders/:id` |
| `(platform)/channels/page.tsx` | `/channels` |
| `(platform)/sales/page.tsx` | `/sales` |
| `(platform)/sales/access-reports/page.tsx` | `/sales/access-reports` |
| `(platform)/reports/page.tsx` | `/reports` |
| `(platform)/reports/egress/page.tsx` | `/reports/egress` |
| `(platform)/payouts/page.tsx` | `/payouts` |
| `(platform)/staff/page.tsx` | `/staff` |
| `(platform)/team/page.tsx` | `/team` |
| `(platform)/audit/page.tsx` | `/audit` |
| `(platform)/settings/page.tsx` | `/settings` |
| `(platform)/settings/branding/page.tsx` | `/settings/branding` |
| `(platform)/settings/payments/page.tsx` | `/settings/payments` |
| `(platform)/settings/organization/page.tsx` | `/settings/organization` |
| `(platform)/settings/team/page.tsx` | `/settings/team` |

### Access / scanner (flat — shared across hosts)

| File | URL | Notes |
|---|---|---|
| `(platform)/access/page.tsx` | `/access` | Hub acceso; landing en `acceso.*` |
| `(platform)/access/reports/page.tsx` | `/access/reports` | PROMOTER-safe |
| `(platform)/access/devices/page.tsx` | `/access/devices` | |
| `(platform)/access-zones/page.tsx` | `/access-zones` | |
| `(platform)/scanner/page.tsx` | `/scanner` | SCANNER post-login |
| `(platform)/scanner/mobile/page.tsx` | `/scanner/mobile` | |
| `(platform)/access-control/**` | `/access-control…` | Legacy; middleware **301** → árbol `/access*` |
| `(platform)/zones/page.tsx` | `/zones` | Legacy → `/access-zones` |
| `(platform)/dispositivos/page.tsx` | `/dispositivos` | Legacy → `/access/devices` |
| `(platform)/validaciones/page.tsx` | `/validaciones` | Legacy → `/access/reports` |

### Event Workspace (disk WIP — param `[eventId]`)

| File | URL |
|---|---|
| `events/[eventId]/layout.tsx` | wraps all below with `EventWorkspaceLayout` |
| `events/[eventId]/page.tsx` | `/events/:eventId` (overview) |
| `events/[eventId]/ventas/page.tsx` | `/events/:eventId/ventas` |
| `events/[eventId]/taquillas/page.tsx` | `/events/:eventId/taquillas` |
| `events/[eventId]/accesos/page.tsx` | `/events/:eventId/accesos` |
| `events/[eventId]/usuarios/page.tsx` | `/events/:eventId/usuarios` |
| `events/[eventId]/pagina-publica/page.tsx` | `/events/:eventId/pagina-publica` |
| `events/[eventId]/configuracion/page.tsx` | `/events/:eventId/configuracion` |
| `events/[eventId]/hub/page.tsx` | `/events/:eventId/hub` (centro de mando / tabs legacy) |

Supporting (not pages): `AccessPanel`, `InventoryPanel`, `ChannelsPanel`, `ScheduleTab`, `tabs.ts`, `format.ts`, `event-hub.module.scss`, etc.

### Chrome components (not routes)

- `components/shell/*` — `PlatformShell`, sidebar, topbar, breadcrumbs, cmd-k  
- `components/event-workspace/*` — context, layout, switcher, `event-nav.ts`  
- `middleware.ts` — host gate + legacy access redirects + PROMOTER ops block  
- `lib/admin-surface.ts` — `platform | manager | access` by host

---

## 2. Classification table

**Leyenda acción:** KEEP | REFACTOR | MERGE | MOVE | DELETE | CREATE  
**Ruta objetivo** alineada al prompt Adam (EN). Donde el WIP usa ES, la acción es **REFACTOR** (alias/redirect), no borrar a ciegas.

| Ruta actual | Problema | Ruta objetivo | Acción | Dependencias |
|---|---|---|---|---|
| `/` | OK redirect | `/` → `/dashboard` o role landing | KEEP | `app/page.tsx`, middleware acceso |
| `/dashboard` | Mezcla platform home + manager “panel vivo”; no es “overview GLOBAL” puro | `/dashboard` (GLOBAL) | REFACTOR | `PlatformHome` / manager dashboard split |
| `/events` | Lista OK; nav “Evento” en manager apunta aquí como si fuera un solo evento | `/events` | KEEP | `events/page.tsx` |
| `/events/nuevo` | OK GLOBAL create | `/events/nuevo` (o `/events/new`) | KEEP | create modal/page |
| `/events/:id` (histórico `[id]`) | Renombrado a `[eventId]` en WIP | `/events/:eventId` | KEEP | disk WIP |
| `/events/:eventId` overview | Existe WIP; labels ES | `/events/:eventId` | KEEP | EventWorkspace* |
| `/events/:eventId/ventas` | Segmento ES; filtrado client-side orders | `/events/:eventId/sales` (+ nested `/orders/:orderId`) | REFACTOR | orders API `eventId`, redirects |
| `/events/:eventId/taquillas` | ES; no es POS real | `/events/:eventId/box-office` | REFACTOR | channels health / link `taquilla.*` |
| `/events/:eventId/accesos` | ES; scanner sigue flat | `/events/:eventId/access` (+ zones, devices, scanner) | MOVE | scanner, access-zones |
| `/events/:eventId/usuarios` | ES; team event-scoped UI incompleta | `/events/:eventId/users` | REFACTOR | `/mobile/team`, assignments |
| `/events/:eventId/pagina-publica` | ES | `/events/:eventId/public-page` | REFACTOR | iframe storefront |
| `/events/:eventId/configuracion` | ES; solapa con org settings | `/events/:eventId/settings` | REFACTOR | hub publish/pricing |
| `/events/:eventId/hub` | “Centro de mando” compite con overview + settings | merge into overview / settings / analytics | MERGE | hub panels |
| — | Falta analytics de evento | `/events/:eventId/analytics` | CREATE | metrics APIs |
| — | Falta channels nested | `/events/:eventId/channels` | CREATE | `channels/page` + ChannelsPanel |
| `/orders`, `/orders/:id` | GLOBAL-only hoy; también sirven manager flat | GLOBAL `/orders`; EVENT via sales | KEEP (global) + MOVE copies | query scope |
| `/channels` | Flat org/event unclear | GLOBAL list opcional; primary under event | MOVE | channel-management API |
| `/sales` | Hub ventas manager, no event-scoped | GLOBAL sales rollup **or** deprecate → event | REFACTOR | sales page |
| `/reports`, `/reports/egress` | Cross / org | GLOBAL `/analytics` o `/reports`; event under `:id/analytics` | REFACTOR | metrics |
| `/payouts` | Platform/org | GLOBAL (platform) | KEEP | — |
| `/scanner`, `/scanner/mobile` | Flat; acceso host + manager | Prefer `/events/:id/access/scanner`; keep aliases for `acceso.*` | MOVE + KEEP aliases | middleware allowlist |
| `/access`, `/access/*`, `/access-zones` | Flat; correct for `acceso.*` host | Host acceso: KEEP flats **or** deep-link event; admin: nest under event | KEEP (host) / MOVE (platform) | middleware |
| `/access-control/**`, `/zones`, `/dispositivos`, `/validaciones` | Legacy shells | redirects already | DELETE pages after 301 stable | middleware |
| `/staff`, `/team`, `/settings/organization` | Org team vs event users | GLOBAL team; event `/users` | REFACTOR | RBAC UI |
| `/settings/*` | Org branding/payments | GLOBAL settings; event settings separate | KEEP global / CREATE event | — |
| `/clients`, `/tenants`, `/themes`, `/domains`, `/billing` | Platform-only | GLOBAL platform | KEEP | platform nav |
| `/operation` | Manager subdivision hub | optional GLOBAL hub | KEEP or MERGE → dashboard | SubdivisionHub |
| `/audit` | Org/platform | GLOBAL; event audit nested later | KEEP | — |
| `/embed/*` | FICTI panel iframe | KEEP | — | CSP frame-ancestors |
| Login landings | Host-based, SCANNER→scanner only | Role+assignment SurfaceResolver | REFACTOR | bootstrap /me |

---

## 3. Navigation map

### 3.1 Current (by host)

Fuente: `components/shell/nav-config.ts` → `getNavGroups(mode)`.

```
admin. / admin-preview.     → PLATFORM_NAV_GROUPS
manager.{slug}. / admin.{slug}. → MANAGER_NAV_GROUPS
acceso.{slug}.              → ACCESS_NAV_GROUPS  (+ middleware jail)
```

**PLATFORM (GLOBAL hoy)**  
Plataforma: Inicio, Clientes, Tenants, Temas, Dominios  
Operación cross: Eventos, Órdenes, Liquidaciones, Reportes  
Gobierno: Auditoría  
Config: Pagos, Org activa  

**MANAGER (tenant — flat, no EVENT MODE)**  
Operación: Panel vivo, Evento(`/events`), Órdenes  
Control de accesos: Escáner, Zonas, Informes (audience por rol)  
Ventas: Canales, Reportes, Liquidaciones  
Equipo: Personal, Organización, Auditoría  
Config: Marca, Pagos  

**ACCESS**  
Hub `/access`, Escáner, Móvil, Zonas, Informes, Dispositivos  

**Event WIP subnav** (`event-nav.ts`) — *además* del sidebar host, solo bajo `/events/:eventId/*`:  
Overview · Ventas · Taquillas · Accesos · Usuarios · Página pública · Configuración · Centro de mando  

→ Esto es **dual chrome parcial** (sidebar GLOBAL/manager + subnav evento), **no** dual MODE (sidebar que cambia de ítems).

### 3.2 Target

```
┌──────────────── GLOBAL MODE ────────────────┐
│ Sidebar: Dashboard, Events, (Clients…),     │
│          Org settings, Audit, Cmd-K         │
│ Content: cross-event                          │
│ CTA: Open event → enters EVENT MODE           │
└──────────────────────────────────────────────┘
                      │
                      ▼
┌──────────────── EVENT MODE ─────────────────┐
│ Context bar: EventSwitcher + Back to Global │
│ Sidebar (or primary nav):                   │
│   Overview, Sales, Box-office, Access,      │
│   Channels, Users, Analytics, Public page,  │
│   Settings                                    │
│ Breadcrumb: Experience / Events / {Name} / …│
└──────────────────────────────────────────────┘
```

**Host overlays (no romper):**

| Host | Mode default | Nota |
|---|---|---|
| `admin.experiencebt…` | GLOBAL | Multi-cliente |
| `manager.{slug}.` | GLOBAL del tenant → abrir evento | Hoy es flat; migrar sin quitar `/dashboard` |
| `acceso.{slug}.` | Access-only jail | Puede quedar en paths planos con eventId implícito por tenant, o forzar `/events/:id/access` |

---

## 4. User flows (entry → landing)

### Superadmin (`SUPER_ADMIN` @ `admin.*`)

1. `/login` → cookie session  
2. `homeHref` = `/dashboard` (platform)  
3. Objetivo: overview GLOBAL (todos clientes/eventos) → `/events` → `/events/:id` EVENT MODE  

**Gap:** dashboard platform ≠ executive GLOBAL; event workspace WIP no es default path desde lista con dual-mode shell.

### Manager / Promoter / Venue (`manager.*` / `admin.{slug}.*`)

1. Login → `/dashboard` (manager “panel vivo”)  
2. Nav “Evento” → `/events` (lista), luego detalle  
3. PROMOTER en paths ops → middleware → `/access/reports`  

**Gap:** no aterriza en EVENT MODE; taquilla real vive en app `taquilla.*` (fuera de admin).

### Taquillero (`TAQUILLA`)

1. Producto correcto: **`taquilla.{slug}.`** (otra app), no admin  
2. Si entra a manager: hoy mismos flats; sin landing “box-office del evento”  

**Gap:** crear deep link admin `/events/:id/box-office` que enlace/embeda POS sin romper host taquilla.

### Access operator (`SCANNER` / ops @ `acceso.*` o manager)

1. Login: `SCANNER` → **`/scanner`** (`login/page.tsx` `homeForRole`)  
2. Host `acceso.*`: `/` → `/access`; jail fuera de access tree  
3. Objetivo: 1 evento asignado → `/events/:id/access` (o scanner); N eventos → picker  

**Gap:** no hay SurfaceResolver web; eventId no está en URL de scanner.

---

## 5. URL map target

```
/                              → redirect GLOBAL home
/dashboard                     → GLOBAL overview
/events                        → event list (GLOBAL)
/events/nuevo                  → create (GLOBAL)

/events/:eventId               → EVENT overview
/events/:eventId/sales         → orders list (+ /sales/orders/:orderId)
/events/:eventId/box-office    → taquilla health / link POS / will-call ops
/events/:eventId/access        → access hub
/events/:eventId/access/scanner
/events/:eventId/access/zones
/events/:eventId/access/devices
/events/:eventId/channels
/events/:eventId/users
/events/:eventId/analytics
/events/:eventId/public-page
/events/:eventId/settings

# GLOBAL retain (platform / org)
/clients /tenants /themes /domains /billing
/orders (cross) /payouts /audit /settings/*

# Host aliases (compatibility — Agent 6)
/scanner          → resolve event + redirect or keep for acceso.*
/access/*         → keep for acceso.* ; 302 from admin to nested when event known
/events/:id/ventas → 301 → .../sales  (etc. ES→EN)
```

**Naming decision for Agents 4–6:** prompt Adam usa **EN** (`sales`, `box-office`, `access`). WIP disco usa **ES**. Canon = **EN**; ES = temporary redirects. Labels UI siguen en español.

---

## 6. What already maps to Event Workspace

| Pieza | Path | Estado |
|---|---|---|
| Route param rename | `[id]` → `[eventId]` | Dirty WIP |
| Layout + provider | `events/[eventId]/layout.tsx`, `EventWorkspaceContext.tsx` | Dirty WIP |
| Chrome | `EventWorkspaceLayout.tsx`, `EventSwitcher.tsx`, `event-workspace.module.scss` | Dirty WIP |
| Nav model | `event-nav.ts` (ES segments + permissions) | Dirty WIP |
| Overview | `events/[eventId]/page.tsx` | Dirty WIP |
| Module stubs | `ventas`, `taquillas`, `accesos`, `usuarios`, `pagina-publica`, `configuracion` | Dirty WIP |
| Legacy hub | `hub/page.tsx` + panels (inventory, pricing, schedule, marketing, access) | Renombrado desde page antigua |
| Shell breadcrumbs | `routes.ts` — labels genéricos; **sin** nombres de sección evento ES/EN | Incomplete |
| Cmd-K | `ShellCommandPalette` — navega events list / flat hrefs | No EVENT MODE awareness |
| Master plan §2.5 | Documenta workspace EN segments distintos al WIP | Desalineación WIP ↔ plan ↔ prompt |

**Conclusión:** el esqueleto Event Workspace **ya existe en disco (uncommitted)**. Agents 4+ deben **leer disco**, no recrear desde memoria. Commit/salvar del WIP = turno del agente dueño de esos paths (ver §7).

---

## 7. Ordered implementation plan (Agents 2–9) + file locks

### Parallelismo seguro

```
          ┌─ Agent 2 (tokens/ui) ──────────────┐
Agent 1   ├─ Agent 3 (shell GLOBAL/EVENT) ─────┼─► Agent 6 (redirects) ─► Agent 9 (QA hosts)
(docs ✅) ├─ Agent 4 (workspace routes) ───────┤
          ├─ Agent 5 (module bodies) ──────────┘  (after 4 locks settle)
          ├─ Agent 7 (role landings)
          └─ Agent 8 (cmd-k / breadcrumbs polish)  // can start after 3
```

**Regla:** un path = un agente. No editar fuera del lock. Si el archivo está dirty de otro turno: **parar / preguntar Adam**.

---

### Agent 2 — Design system tokens / components  
**Lock:**
- `packages/ui/src/styles/**` (`tokens.scss`, `theme.scss`, `_variables.scss`, `brands.scss`)
- `packages/ui/src/components/{PageHeader,Tabs,Badge,Button,EmptyState,KpiCard,CommandPalette}*`
- `apps/admin/app/globals.scss` (solo variables shell si faltan; no layouts)

**Out:** no `components/shell`, no `app/(platform)/events/**`  
**Done when:** tokens GLOBAL vs EVENT density documentados; sin cambios de rutas.

---

### Agent 3 — App shell (sidebar, switcher, breadcrumbs, cmd-k stubs)  
**Lock:**
- `apps/admin/components/shell/**` (PlatformShell, Sidebar, Topbar, breadcrumbs `routes.ts`, CommandPalette, nav-config)
- `apps/admin/app/(platform)/layout.tsx`
- `apps/admin/app/(platform)/shell.module.scss`
- `apps/admin/lib/admin-surface.ts`, `lib/use-admin-surface.ts`

**Out:** no pages under `events/[eventId]/**` (consume `isEventWorkspacePath` from event-nav — **read-only** o pedir a Agent 4 export estable)  
**Done when:** sidebar items swap GLOBAL ↔ EVENT; stub “Back to events”; breadcrumbs understand event sections; cmd-k stub entries for target URLs.

---

### Agent 4 — Event workspace (routes + chrome)  
**Lock:**
- `apps/admin/app/(platform)/events/[eventId]/**` (all)
- `apps/admin/components/event-workspace/**`

**First duty:** `relevo salvar` o commit del WIP existente **antes** de renombrar ES→EN.  
**Done when:** EN segments exist (`sales`, `box-office`, `access`, `channels`, `users`, `analytics`, `public-page`, `settings`); ES 301 stubs optional (or leave for Agent 6); hub merged or demoted.

---

### Agent 5 — Modules migration (page bodies)  
**Lock (after Agent 4 route folders exist):**
- Bodies only inside `events/[eventId]/{sales,box-office,access,channels,users,analytics,public-page,settings}/**`
- May **read** and gradually thin: `(platform)/orders/**`, `channels/**`, `scanner/**`, `access*/**`, `reports/**` — but **MOVE ownership**: once a module is nested, flat page becomes redirect-only (Agent 6)

**Out:** shell, middleware, packages/ui  
**Done when:** each EVENT module renders real data scoped by `eventId` (no client-only title/slug filter where API supports id).

---

### Agent 6 — Routing redirects + middleware  
**Lock:**
- `apps/admin/middleware.ts`
- New `apps/admin/lib/event-route-aliases.ts` (or similar)
- Flat legacy `page.tsx` that only `redirect()` — coordinate list with Agent 5

**Out:** UI components  
**Done when:** ES→EN 301; flat→nested where safe; **`acceso.*` jail unbroken**; PROMOTER ops rules preserved.

---

### Agent 7 — Role landings / SurfaceResolver web  
**Lock:**
- `apps/admin/app/login/**` (landing helpers only)
- `apps/admin/app/page.tsx`
- New `apps/admin/lib/surface-resolver.ts` (web port of mobile rules)
- Optional: thin calls to `/mobile/bootstrap` from admin session layer (`lib/use-session.ts` **surgical**)

**Out:** event pages, shell nav structure (consume home hrefs)  
**Done when:** Superadmin→dashboard; multi-event manager→`/events`; single-event ops→module; SCANNER→access/scanner with eventId when known.

---

### Agent 8 — Cmd-K + breadcrumbs depth  
**Lock:**
- `ShellCommandPalette.tsx`, `routes.ts` / `ShellBreadcrumbs.tsx` only (if Agent 3 left stubs)

**Done when:** search jumps to `/events/:id/sales` etc.; crumbs show event title (from workspace context or light fetch).

---

### Agent 9 — Host / role QA matrix (no feature work)  
**Lock:** docs only — `docs/EXPERIENCE-WEB-IA-QA.md` (create) or checklist section  
**Verify:** `admin.*`, `manager.terror.*`, `acceso.terror.*`, embed panel, PROMOTER, SCANNER, SUPER_ADMIN  
**Out:** production code unless fixing broken landings with Agent 6/7.

---

## 8. Risks

| Risk | Why | Mitigation |
|---|---|---|
| Break `acceso.{slug}.` jail | Middleware allowlist is path-prefix based | Agent 6 keeps flat aliases; nested URLs added to allowlist |
| Break `manager.*` landings | `/dashboard` + nav flats are muscle memory | Soft migrate: flats redirect after EVENT MODE stable |
| Break `admin.*` platform | Cross-client `/orders` `/events` | Keep GLOBAL routes; don’t force eventId |
| PROMOTER sees scanner | Already gated; nested `/access/scanner` must reuse audience | Share `isAccessOpsPath` helpers |
| Embed / FICTI `panel.` | CSP + `/embed/*` | Don’t change frame-ancestors; don’t touch DigitalOcean FICTI |
| Uncommitted Event Workspace WIP | Parallel agents rewrite = data loss | Agent 4 owns + salvar first; others read-only |
| ES vs EN vs Master Plan §2.5 | Three naming schemes | Canon = Adam prompt EN; update master plan pointer (this doc) |
| Taquilla app split | POS not in admin | `box-office` = ops + deep link, not reimplement POS |
| RBAC migration not in prod | Event-scoped perms UI can lie | Gate UI on permissions; don’t assume assignments in prod yet |
| Cmd-K hits flat `/orders` | Wrong scope in EVENT MODE | Agent 8 contextual actions |

---

## 9. Top 10 architectural gaps

1. **No true GLOBAL vs EVENT MODE** — host sidebars ≠ mode switch.  
2. **Modules live at root** (`/orders`, `/scanner`, `/channels`) instead of under `/events/:eventId`.  
3. **URL vocabulary split** — WIP ES vs prompt EN vs master plan EN variants.  
4. **Event Workspace uncommitted** — parallel risk.  
5. **Hub vs Overview duplication** — `/hub` competes with overview/settings.  
6. **Sales scoped by title/slug client-side** — not `eventId` API filter.  
7. **No `/analytics` (event) or `/channels` nested**.  
8. **Role landings host-centric** — missing single-event fast-path.  
9. **Access host vs Event access** — two IAs for the same craft.  
10. **Cmd-K / breadcrumbs** — unaware of EVENT MODE and section labels.

---

## 10. Recommended parallel launch list

| Agent | Start now? | File locks (summary) |
|---|---|---|
| **2** Design tokens | YES | `packages/ui/src/styles/**`, selected UI components, `globals.scss` tokens only |
| **3** App shell | YES | `components/shell/**`, platform `layout`, `shell.module.scss`, `admin-surface*` |
| **4** Event workspace | YES **after** salvar/commit own WIP | `events/[eventId]/**`, `components/event-workspace/**` |
| **5** Modules | WAIT for Agent 4 EN folders | nested module pages only |
| **6** Redirects | WAIT for EN paths exist | `middleware.ts`, alias map, redirect-only flats |
| **7** Landings | YES (low collision) | `login/**` helpers, `app/page.tsx`, `surface-resolver.ts` |
| **8** Cmd-K/crumbs | AFTER Agent 3 stubs | palette + breadcrumbs files only |
| **9** Host QA | AFTER 6–7 | docs checklist |

**Do not launch** agents against `apps/api`, `apps/web`, `apps/taquilla`, `apps/corporate`, mobile, or FICTI.

---

## 11. Disk note (handoff)

Al momento de esta auditoría, `relevo.ps1 estado` reportó ~21 paths dirty bajo Event Workspace. Este documento **no** los modifica. El siguiente agente que toque admin Event Workspace debe ejecutar `salvar` o coordinar con Adam antes de editar.
