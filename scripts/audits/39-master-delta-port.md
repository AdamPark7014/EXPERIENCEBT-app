# 39 — Master / live Flask delta → Nest port

**Date:** 2026-07-31  
**Workspaces:** prefer `C:/dev/Registro-eventos-app` (also OneDrive twin)  
**Mode:** Local port only — **no production 80/443 cutover**, **no deletion of old Flask folders**, **no `docker compose down -v`**

---

## Sources inspected

| Source | Result |
|--------|--------|
| Git remotes (both workspaces) | `origin` = `https://github.com/diego212d/sistema-registro-eventos` |
| Default branch | **`main` only** (no `master` ref on remote) |
| Tip | `988252e` — *Limpieza de historial y configuración segura de variables de entorno* (2026-07-27) |
| `git fetch origin` | HEAD == `origin/main` (already up to date) |
| Local Flask tree vs HEAD | `backend/`, `frontend/`, `css/` **match** committed tip (no local uncommitted Flask product diffs) |
| Live droplet SSH `:22` | **Unreachable** from this agent host (`TcpTestSucceeded=False`; ping + `:80` OK) |
| Live HTTP (readonly GET) | Compared production HTML/CSS at `https://experiencebt.com.mx` vs local github tip |
| Staging Nest `:8080` | Healthy (`/health` → `{"ok":true,"db":true,"redis":true}`) — **not** updated in this pass |

---

## Commits / files on github `main` not yet “in Nest”

Github `main` is the **legacy Flask** history. The Nest monorepo (`apps/`, `packages/`, `infra/`, `scripts/`) is **untracked overlay** on the same clone — there is no separate Nest remote tip.

Product surface on tip `988252e` was already largely ported in prior audits (`01`–`05`, `03` scan, `02` mail, Gabor badge, `legacyNumericId`, confirm→badge). **No new github commits** since that baseline.

---

## Live-vs-github deltas (meaningful)

Readonly GET of production HTML showed **unpushed live Flask edits** beyond github `main`:

| Area | Github / local Flask | Live production | Nest before this pass |
|------|----------------------|-----------------|------------------------|
| `/escanear` UI | Inline HTML: entrada/salida only | Adds **`tipo_filtro`** select (`TODOS` / `ALUMNO` / `EMPRESARIO` / `ELISA_CARRILLO`); preserves `?modo=&filtro=` on next link | Entrada/salida only — **missing door filter** |
| `/eventoelisa` form | nombre, email, telefono, cp + submit | Adds **`boletos`** select (1\|2); submit button **commented out** on live (likely WIP/break) | No boletos field |
| Scan miss copy | “El ID … no se encuentra registrado.” | “El boleto … no existe.” | Nest uses “Código inválido” (intentional modern copy) |
| Other GET pages (`/`, `/empresarios`, CSS) | Match live (whitespace-normalized) | Same | N/A |

**Could not pull live `app.py`** (SSH :22 closed). Server-side filtro/boletos behavior inferred from live UI + one prior miss-scan response shape; boletos entrada-limit interpretation documented below.

---

## What was ported (this pass)

### 1. Scanner door filter (`tipo_filtro` / `filtro`)

| Layer | Files |
|-------|-------|
| API DTO | `apps/api/src/scan/scan.dto.ts` — optional `filtro` (`TODOS`\|`ALUMNO`\|`EMPRESARIO`\|`ELISA_CARRILLO`), aliases via transform |
| API service | `apps/api/src/scan/scan.service.ts` — deny when door filter ≠ registration kind |
| API controller | `apps/api/src/scan/scan.controller.ts` — wire `filtro` / `tipo_filtro` on JSON + legacy form + query |
| Web UI | `apps/web/components/scanner/ScannerPanel.tsx` (+ `.module.scss`) — door `<select>`; posts `filtro`; updates `?filtro=` |
| Web page | `apps/web/app/escanear/page.tsx` — reads `?filtro=` / `?tipo_filtro=` (Suspense) |
| Tests | `apps/api/src/scan/scan.service.test.ts` — filtro mismatch + boletos=2 second entrada |
| Shared | `packages/shared/src/types.ts` (+ `index.ts`) — `ScanFiltro` |

### 2. Elisa `boletos` (1\|2)

| Layer | Files |
|-------|-------|
| DTO | `apps/api/src/registrations/dto/elisa.dto.ts` — `boletos` default `1`, `@IsIn([1,2])` |
| Service | `apps/api/src/registrations/registrations.service.ts` — stores `{ boletos }` in `legacyPayload` |
| Legacy alias | `apps/api/src/registrations/registrations.controller.ts` — maps form `boletos` |
| Web | `apps/web/app/eventoelisa/page.tsx` — select “Cantidad de boletos” (submit kept enabled) |
| Shared | `ElisaRegistrationInput.boletos?: 1 \| 2` |
| Scan limit | `ScanService` uses `legacyPayload.boletos` as max entradas (default 1; `2` allows two successful entradas) |

---

## Intentionally skipped (with reason)

| Item | Reason |
|------|--------|
| Drop-in Flask HTML responses for `registro_*` / confirm | Product is Nest JSON + Next wizards (accepted in `01` / GO-NOGO) |
| Restore `/` as alumno form | Marketing hub + `/estudiantes` is the new product decision |
| Legacy `/css/*` static parity | Next SCSS modules; no external consumers required |
| Exact live miss-scan Spanish (“El boleto no existe”) | Nest already uses consistent “Código inválido” |
| Live submit-button disabled on `/eventoelisa` | That looks like a live WIP/bug; Nest keeps a working submit |
| Second PDF / second QR email when `boletos=2` | Live server logic unreachable via SSH; stored + door limit only — revisit if ops confirms 2 attachments |
| Sync / redeploy staging `:8080` | Optional; builds must be green first — **left for operator** |
| Production 80/443 cutover | Explicitly forbidden |
| Delete old Flask folders on droplet | Explicit **NO-GO** (`24-delete-old-folders-NOGO.md`) |
| SSH pull of live `app.py` | Port 22 blocked from agent network |

---

## Build / typecheck

From `C:/dev/Registro-eventos-app` (this session):

| Step | Result |
|------|--------|
| `npm run build --workspace=@registro/shared` | **exit 0** |
| `npm run build --workspace=api` | **exit 0** |
| `npm run typecheck --workspace=api` | **exit 0** |
| `tsx --test apps/api/src/scan/scan.service.test.ts` | **13/13 pass** |
| `npm run build --workspace=@registro/web` | **exit 0** |

Also tightened Prisma `RegistrationKind` typing in `scan.service.ts` / `registrations.service.ts` so API build stays green.

---

## Deploy blockers (unchanged by this port)

This delta does **not** clear cutover. Still blocked by `00-GO-NOGO.md`:

- **B1** infra coexistence / prod 80/443 rehearsal  
- **B2** legacy import + `legacyNumericId` on cutover DB  
- **B3** production secrets on host  
- **B4** E2E smoke behind staging nginx  

**Nothing in this port newly blocks staging sync** once builds are green; staging sync remains optional and operator-driven.

---

## Verdict

| Question | Answer |
|----------|--------|
| Does github `master`/`main` have newer commits than the Nest port baseline? | **No** — tip still `988252e` |
| Are there meaningful unported live deltas? | **Yes** — door `tipo_filtro` + Elisa `boletos` (ported above) |
| Ready for production cutover? | **No** — prior GO-NOGO blockers remain |
| Staging sync done? | **No** (optional next step after green build) |
