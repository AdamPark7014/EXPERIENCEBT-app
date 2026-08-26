# Stack audit checklist

Audit date: 2026-07-30  
Workspace: `Registro-eventos-app` (Nest API + Next web + shared + Compose)

Legend: **PASS** = present and matches the requirement · **FAIL** = missing or broken vs requirement

---

## 1. Web routes (Next `apps/web`)

| Item | Status | Evidence / notes |
|------|--------|------------------|
| Home `/` | **PASS** | `apps/web/app/page.tsx` — brand + CTAs to empresa / estudiante / eventoelisa |
| `/empresarios` wizard | **PASS** | `apps/web/app/empresarios/page.tsx` — form → review → confirm via `WizardShell` |
| `/estudiantes` wizard | **PASS** | `apps/web/app/estudiantes/page.tsx` — same 3-step wizard |
| `/eventoelisa` | **PASS** | `apps/web/app/eventoelisa/page.tsx` — form + success |
| `/escanear` | **PASS** | `apps/web/app/escanear/page.tsx` → `ScannerPanel` |
| `/validar` | **PASS** | `apps/web/app/validar/page.tsx` (+ `/validar/[uuid]`) |
| `/confirmar` | **PASS** | `apps/web/app/confirmar/[token]/page.tsx` (+ legacy `/confirmar_generico/[token]`) |

Aliases present (not required, noted): `/alumnos` → `/estudiantes`, `/registro-empresa` → `/empresarios`.

---

## 2. API (`apps/api`)

| Item | Status | Evidence / notes |
|------|--------|------------------|
| Registrations | **PASS** | `registrations.controller.ts` + `registrations.service.ts` — empresa / estudiante / elisa, confirm, get-by-uuid, legacy `registro_*` |
| Scan | **PASS** | `scan.controller.ts` + `scan.service.ts` — `POST /api/scan`, legacy `/escanear`, `/validar` |
| Mail | **PASS** | `mail.module.ts` + `mail.service.ts` — BullMQ enqueue + Brevo send (dev skip if `API_KEYY` empty) |
| Worker | **PASS** | `src/worker.ts` + Compose `worker` service (`node dist/worker.js`) |
| Prisma | **PASS** | `prisma/schema.prisma`, init migration, `PrismaModule` / `PrismaService`, seed + `import-legacy.ts` |

Wired in `AppModule`: Registrations, Scan, Mail, Prisma.

---

## 3. Infra

| Item | Status | Evidence / notes |
|------|--------|------------------|
| `docker-compose.yml` | **PASS** | db, redis, api, worker, web, nginx + volumes/network |
| nginx | **PASS** (file exists) | `infra/nginx/default.conf` mounted in Compose |
| Prod overlay | **PASS** | `infra/docker/docker-compose.prod.yml` logging overrides |

---

## 4. Shared options & empresa form rules

| Item | Status | Evidence / notes |
|------|--------|------------------|
| Shared options without `Estudiante` in `POSICION_EMPRESA` | **PASS** | `packages/shared/src/options.ts` — Propietario / Gerente / Ejecutivo / Consultor / Otro only; re-exported from `packages/shared/src/index.ts` |
| No talleres section in empresa form | **PASS** | `EmpresaForm.tsx` sections: contacto, personales, perfil (posición / área / productos). No taller/talleres fields |

---

## 5. Gaps to fix (priority)

### P0 — nginx vs Next UI (production routing)

**FAIL for deploy UX:** `infra/nginx/default.conf` sends `/confirmar`, `/escanear`, and `/validar` to **api_upstream**. The Next UIs for those paths never receive browser traffic behind Compose nginx.

- Staff opening `/escanear` or `/validar` get Nest JSON/legacy handlers, not `ScannerPanel`.
- Email/QR targets like `PUBLIC_APP_URL/validar/<uuid>` hit the API GET, not the web page.
- `/confirmar/<token>` hits Nest JSON confirm, not `ConfirmLanding` (double-confirm risk if both are used).

**Fix:** Proxy browser HTML routes to `web_upstream`; keep API scan/confirm under `/api/...` (and only use Nest `/escanear` POST for Zebra if still needed via a distinct path or method-aware location).

### P1 — confirm / mail / boleto consistency

| Gap | Status | Notes |
|-----|--------|-------|
| Confirmation link in email | **FAIL** | Mail HTML says “Registro confirmado” + QR on enqueue; no `/confirmar/{token}` CTA. `confirmationToken` is stored but unused in mail body. |
| `confirmado` flag vs mail copy | **FAIL** | Create path leaves `confirmado: false` while outbound mail already claims confirmation. |
| Redirect `/boleto/:uuid` | **FAIL** | `confirmByToken` returns `redirect: /boleto/...` but no `apps/web/app/boleto` route exists. |

### P2 — small holes fixed in this audit

| Gap | Status | Notes |
|-----|--------|-------|
| Missing imports in `registrations.service.ts` (`randomUUID`, `BadgeService`, `BadgePreview`) | **PASS** (fixed) | Would not compile otherwise |
| `/empresarios` used raw `NEXT_PUBLIC_API_URL \|\| localhost:4000` instead of `postJson` | **PASS** (fixed) | Empty build-time API URL would call localhost from the browser |

---

## 6. Summary scorecard

| Area | Result |
|------|--------|
| Required web routes exist | **PASS** (7/7) |
| API registrations + scan + mail + worker + prisma | **PASS** (5/5) |
| docker-compose + nginx files | **PASS** |
| Shared `POSICION_EMPRESA` without Estudiante | **PASS** |
| No talleres in empresa form | **PASS** |
| Production nginx route split for UI pages | **FAIL** — must fix before cutover |
| Confirm email / `confirmado` / boleto redirect | **FAIL** — product gaps |

**Verdict:** Codebase coverage for the listed surfaces is largely complete. Blockers for production cutover are nginx routing of `/confirmar` `/escanear` `/validar` to the API instead of Next, plus confirm-mail / `confirmado` / missing `/boleto` alignment.
