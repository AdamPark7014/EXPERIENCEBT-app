# Audit 05 — Estudiante / ELISA field & flow parity

**Date:** 2026-07-30  
**Scope:** `frontend/alumnos.html`, `frontend/eventoelisa.html`, `backend/app.py` handlers vs `apps/web` estudiantes/elisa pages, DTOs, aliases, confirmation.  
**Mode:** AUDIT ONLY — no deploy.

**Verdict:** **FAIL** overall (legacy alumno POST incompatible with new required fields; confirm mail/link flow broken vs legacy; nginx steals Next confirm pages).

---

## Summary table

| Area | Status | Notes |
|------|--------|-------|
| Estudiante fields (mail, nombre, apellido, teléfono) | **PARTIAL** | New form/DTO correctly require all four; legacy HTML/DB only had `nombre` + `email` |
| ELISA fields (nombre, email/correo, teléfono, CP) | **PASS** | Field set matches; naming `email`→`correo`/`codigoPostal` mapped |
| `/alumnos` alias | **PASS** | Next `redirect('/estudiantes')` |
| `/registro_alumno` alias | **FAIL** | Route exists, but legacy body (`nombre`+`email` only) bypasses DTO validation and stores empty apellido/teléfono |
| `/registro_eventlisa` alias | **PASS** | Maps `email`/`cp` → DTO; field parity OK |
| Confirmation pages | **FAIL** | Next UI exists; nginx proxies `/confirmar*` to API JSON; mail has no confirm link; QR mailed on create |
| Mail (estudiante/elisa) | **FAIL** | Legacy: link-only → badge on confirm. New: “confirmed + QR” on create; `confirmByToken` sends no badge |

---

## 1. Estudiante — `mail`, `nombre`, `apellido`, `telefono`

### Legacy

| Source | Fields |
|--------|--------|
| `frontend/alumnos.html` | `nombre` (full name, uppercase), `email` |
| `POST /registro_alumno` | Reads `nombre`, `email` only |
| `Registro_Alumnos` model | `Nombre`, `Correo` (array) — **no** apellido, **no** teléfono |

### New

| Source | Fields |
|--------|--------|
| `EstudianteForm` / `EstudianteFormData` | `email`, `nombre`, `apellidoPaterno`, `telefono` (10 digits) |
| `EstudianteDto` | Same four; `@IsEmail`, `@MinLength(1)` names, `@Matches(/^[0-9]{10}$/)` teléfono |
| `createEstudiante` | Persists `email`, `nombre`, `apellidoPaterno`, `telefono`, `kind: 'estudiante'` |
| `@registro/shared` `EstudianteRegistrationInput` | Same four |

### Field checklist

| Field | Legacy form | Legacy DB | New UI | New DTO | New DB | Status |
|-------|-------------|-----------|--------|---------|--------|--------|
| mail / email | `email` | `Correo[]` | `email` | `email` (+ legacy map accepts `correo`) | `email` | **PASS** (expanded naming OK) |
| nombre | full-name single field | `Nombre` | given name only | `nombre` | `nombre` | **PARTIAL** — semantics changed (full → first) |
| apellido | ❌ absent | ❌ | `apellidoPaterno` required | required | `apellidoPaterno` | **PASS as new brief** / **FAIL vs literal legacy parity** |
| telefono | ❌ absent | ❌ | required 10 digits | required | `telefono` | **PASS as new brief** / **FAIL vs literal legacy parity** |

**Intentional expansion:** New estudiante registration matches the requested four-field set (`mail`, `nombre`, `apellido`, `telefono`). Legacy alumno was intentionally thinner.

**Gaps inside the new stack:**

- Wizard badge preview passes only `data.nombre` — omits `apellidoPaterno` on review/confirm badges (`EstudianteReview`, `EstudianteConfirm`). Mail/API badge builders *do* join both names.
- Legacy import (`importAlumnos`) only maps `Nombre` + `Correo` — imported rows lack apellido/teléfono (expected).

---

## 2. ELISA fields

### Legacy

| Source | Fields |
|--------|--------|
| `frontend/eventoelisa.html` | `nombre`, `email`, `telefono` (10), `cp` (5) → `POST /registro_eventlisa` |
| Handler | `Nombre`, `Telefono`, `CodigoPostal`, `Correo`; unique by email; confirm via `/confirmar_generico/:token` (`tipo: 'eventlisa'`) |
| `Registro_elisaCarrillo` | Same four data columns |

### New

| Source | Fields |
|--------|--------|
| `apps/web/app/eventoelisa/page.tsx` | `nombre`, `correo`, `telefono`, `codigoPostal` → `POST /api/registrations/elisa` |
| `ElisaDto` | `nombre`, `telefono`, `codigoPostal`, `correo` |
| `mapElisaBody` | Accepts `codigoPostal` \| `codigo_postal` \| `cp`; `correo` \| `email` |
| `createElisa` | `kind: 'elisa'`, stores email from `dto.correo` |

### Field checklist

| Field | Legacy | New UI | New DTO | Map / store | Status |
|-------|--------|--------|---------|-------------|--------|
| nombre | ✅ uppercase full name | ✅ | ✅ `MinLength(1)` (UI also min 3) | ✅ | **PASS** (DTO weaker than UI/legacy min-3) |
| email / correo | form `email` | form `correo` | `correo` | maps both; stored as `email` | **PASS** |
| telefono | 10 digits | 10 digits | `^[0-9]{10}$` | ✅ | **PASS** |
| código postal | `cp` 5 digits | `codigoPostal` 5 digits (UI) | `MinLength(1)` only | maps `cp` | **PARTIAL** — backend does not enforce 5 digits |

**Page route:** `/eventoelisa` preserved (Next page). No rename required.

---

## 3. Legacy aliases

### `/alumnos` → estudiantes

| Check | Result |
|-------|--------|
| Next `apps/web/app/alumnos/page.tsx` redirects to `/estudiantes` | **PASS** |
| Nginx `location /` → web | **PASS** (alias reachable) |
| Home CTA links to `/estudiantes` | **PASS** |
| Nest GET `/alumnos` | N/A (page is frontend; not required) |

### `POST /registro_alumno`

| Check | Result |
|-------|--------|
| Nest `@Post('registro_alumno')` → `createEstudiante(mapEstudianteBody)` | Route **exists** |
| Nginx `location /registro_` → API | **PASS** |
| Modern `POST /api/registrations/estudiante` + ValidationPipe | **PASS** for new UI |
| Legacy HTML body (`nombre` + `email` only) | **FAIL** |

**Why FAIL:** `legacyAlumno` does **not** run `EstudianteDto` validation. `mapEstudianteBody` fills `apellidoPaterno` / `telefono` with `''`. `createEstudiante` persists empties. A cutover that keeps the old `alumnos.html` posting to `/registro_alumno` produces incomplete estudiante rows and skips the new required-field contract.

**Fix options (not applied — audit only):**

1. Reject legacy POST unless all four fields present (break old form intentionally), or  
2. Soft-compat: treat missing apellido/teléfono as optional only on legacy alias, or  
3. Retire `/registro_alumno` and force `/estudiantes` only.

### `POST /registro_eventlisa`

| Check | Result |
|-------|--------|
| Alias + `mapElisaBody` (`email`/`cp`) | **PASS** |
| Matches legacy form field names | **PASS** |
| Modern JSON uses `correo` / `codigoPostal` | **PASS** |

---

## 4. Confirmation pages

### Legacy behavior

| Kind | Confirm URL | Token | On success |
|------|-------------|-------|------------|
| Alumno | `/confirmar/<token>` | itsdangerous email string | `confirmado=true`, QR bytes, **gafete PDF email** |
| ELISA | `/confirmar_generico/<token>` | `{email, tipo:'eventlisa'}` | same via generic handler |

### New artifacts

| Artifact | Role |
|----------|------|
| `apps/web/app/confirmar/[token]` | `ConfirmLanding` → `GET /api/registrations/confirm/:token` |
| `apps/web/app/confirmar_generico/[token]` | Same landing (legacy path alias) |
| Nest `GET confirmar/:token` + `confirmar_generico/:token` | Both call `confirmByToken` → **JSON** |
| Nest `GET api/registrations/confirm/:token` | Same service |

### Status breakdown

| Check | Status | Notes |
|-------|--------|-------|
| Next pages exist for both paths | **PASS** | |
| ConfirmLanding UX (loading / success / error) | **PARTIAL** | Service never returns `alreadyConfirmed` or `nombre`/`registration`; “Ya confirmado” UI path mostly dead; canje block still shows |
| Nginx `location /confirmar` → **API** | **FAIL** for Next UI | Browser hit to `/confirmar/...` gets Nest JSON, not `ConfirmLanding`. Same prefix covers `/confirmar_generico` |
| Email includes confirm link | **FAIL** | `buildConfirmationHtml` has QR + “¡Registro confirmado!” — **no** `PUBLIC_APP_URL/confirmar/{token}` |
| `confirmationToken` stored on create | present | Never linked in outbound mail (as of this audit) |
| `confirmByToken` sets `confirmado` | **PASS** | Does **not** enqueue badge/gafete mail |
| Mail on create | **FAIL vs legacy** | `finalizeCreate` → `enqueueConfirmation` sends QR-as-confirmed while `confirmado` still `false` |
| Redirect `/boleto/:uuid` in API result | **FAIL** | No `apps/web/app/boleto` page found |

**Cutover impact:** Old Brevo links (itsdangerous tokens) will not match `registrations.confirmationToken`. New users never receive a clickable confirm URL unless mail is fixed (see parallel mail-flow work).

---

## 5. Side-by-side flow (register → confirm → badge)

```
LEGACY alumno/elisa
  register → email with confirm LINK only
  click link → confirmado=true + gafete/boleto email (PDF/QR)

NEW (current code)
  register → queue mail with QR labeled “confirmado” (confirmado=false in DB)
  optional GET confirm/:token → flips confirmado; no badge mail
  Next ConfirmLanding mostly unreachable behind nginx /confirmar → api
```

---

## 6. PASS / FAIL scorecard (harsh)

| # | Requirement | Status |
|---|-------------|--------|
| 1 | Estudiante collects mail, nombre, apellido, teléfono | **PASS** (new UI/DTO) |
| 2 | Those four match legacy alumno HTML | **FAIL** (legacy only nombre+email) |
| 3 | ELISA nombre, correo, teléfono, CP | **PASS** |
| 4 | `/alumnos` → estudiantes | **PASS** |
| 5 | `/registro_alumno` safe alias for new contract | **FAIL** |
| 6 | `/registro_eventlisa` alias | **PASS** |
| 7 | Confirm pages usable in prod routing | **FAIL** (nginx → API) |
| 8 | Confirm mail + badge after confirm (legacy parity) | **FAIL** |

---

## 7. Recommended fixes (do not deploy from this audit)

1. **Nginx:** Serve `/confirmar` and `/confirmar_generico` from **web** (Next); keep only `/api/registrations/confirm/:token` (and optionally Nest legacy JSON) on API.  
2. **Mail:** Confirmation-link mail on create; badge/QR mail only after `confirmByToken` (align with audit 02 / mail-flow fix).  
3. **Legacy alumno POST:** Validate required apellido+teléfono on alias, or document alias as deprecated and unused.  
4. **ElisaDto:** Add `@Matches(/^\d{5}$/)` (or equivalent) for `codigoPostal`.  
5. **Badge UI:** Pass `[nombre, apellidoPaterno].join(' ')` into `BadgePreview` on estudiante review/confirm.  
6. **ConfirmLanding:** Map already-confirmed from message/`alreadyConfirmed`; include display name in API response; drop or implement `/boleto/:uuid`.

---

## Files reviewed

- Legacy: `frontend/alumnos.html`, `frontend/eventoelisa.html`, `backend/app.py` (`registro_alumno`, `registro_eventlisa`, `confirmar`, `confirmar_generico`, models)
- New web: `apps/web/app/estudiantes/page.tsx`, `apps/web/app/alumnos/page.tsx`, `apps/web/app/eventoelisa/page.tsx`, `apps/web/components/estudiante/*`, `apps/web/app/confirmar/**`, `apps/web/components/confirm/ConfirmLanding.tsx`
- New API: `dto/estudiante.dto.ts`, `dto/elisa.dto.ts`, `registrations.controller.ts`, `registrations.service.ts`, `mail/mail.service.ts`
- Shared: `packages/shared/src/types.ts`
- Infra: `infra/nginx/default.conf`
- Import: `apps/api/prisma/import-legacy.ts` (alumno/elisa mappers)

**Deploy:** not performed.
