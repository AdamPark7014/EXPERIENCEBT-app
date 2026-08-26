# Audit 04 — Empresa form parity

**Scope:** `frontend/empresarios.html` vs `apps/web` EmpresaForm / wizard + `EmpresaDto` + user brief  
**Mode:** AUDIT ONLY — no deploy, no code changes  
**Date:** 2026-07-30

**Sources reviewed**

| Layer | Path |
|---|---|
| Legacy HTML | `frontend/empresarios.html` |
| Web form | `apps/web/components/empresa/EmpresaForm.tsx` |
| Web types | `apps/web/components/empresa/types.ts` |
| Wizard page | `apps/web/app/empresarios/page.tsx` |
| Review / confirm | `EmpresaReview.tsx`, `EmpresaConfirm.tsx` |
| Badge / brand | `BadgePreview.tsx`, `BrandMark.tsx` (`/brand/gabor-logo.svg`) |
| Shared options | `packages/shared/src/options.ts` |
| API DTO | `apps/api/src/registrations/dto/empresa.dto.ts` |
| API option mirrors | `apps/api/src/registrations/registrations.controller.ts` (local const copies) |

**Photo assets:** none found in the workspace (no PNG/JPG of survey sheets). Option lists were audited against legacy HTML labels (same survey content the new brief retains) and against `packages/shared`.

---

## Requirements (PASS / FAIL)

| # | Requirement | Verdict | Evidence |
|---|---|---|---|
| 1 | Remove **Estudiante** from `posicion` | **PASS** | Legacy had `Estudiante / Practicante`. New `POSICION_EMPRESA` = Propietario / director / socio, Gerente, Ejecutivo / Asistente, Consultor, Otro — no Estudiante. Same list in shared + controller + form select. |
| 2 | **No talleres / ponencias** | **PASS** | No `taller` / `ponencia` strings under `apps/web/components/empresa` or `apps/web/app/empresarios`. Legacy HTML also had none; requirement is that new form must not add them. |
| 3 | **email + email confirm** | **PASS** | Form: `email` + `emailConfirm` with match validation. DTO: `@IsEmail()` on both. POST body from page includes both. Legacy had only a single `email` field — confirm is a deliberate new brief addition. |
| 4 | **Área de responsabilidad** options (from photos / survey) | **PASS** | Shared set matches legacy radio values exactly (11 options): Compras, Diseño, Empaque y etiqueta, Operaciones, Producción - Instalación, Otro, Desarrollo de negocios, Diseño de interiores - Arquitecto, Marketing, Planeación, Ventas. Display order differs from legacy grid; labels/values identical. No photo files in repo to cross-check beyond HTML. |
| 5 | **Productos de interés** options (from photos / survey) | **PASS** | Shared set matches legacy checkboxes exactly (15 options): Impresión digital, Maquinaria de serigrafía, Impresión 3D, Decoración de interiores, Wrapping, Medios y sustratos, Tintas y consumibles, Otro, Impresión textil y decoración de prendas, Impresión Empaque y etiqueta, Fabricación textil, Señalización y display, Corte, grabado y acabado, Artículos promocionales, Tampografía. Form requires ≥1; DTO `@ArrayMinSize(1)`. |
| 6 | **Wizard** + **review** + **badge preview** + **Gabor** | **PASS** | `/empresarios`: `WizardShell` steps form → review → confirm. Review shows summary + `BadgePreview` (kind=`empresa`) + `BrandMark` (Gabor SVG). Confirm also shows BrandMark + BadgePreview + canje leyenda. |

### Overall

**PASS** on all six brief requirements.

---

## Field matrix (legacy → new)

| Legacy field | New field | Status |
|---|---|---|
| `nombre` | `nombre` | Kept |
| `apellido_paterno` | `apellidoPaterno` | Kept |
| `apellido_materno` | — | **ACCEPTED DROP** |
| `cargo` | `cargo` | Kept (now required; legacy optional) |
| `empresa` | `empresa` | Kept |
| `lada_pais` | — | **ACCEPTED DROP** |
| `telefono` | `telefono` | Kept (DTO enforces 10 digits) |
| `pais` | — | **ACCEPTED DROP** |
| `codigo_postal` | — | **ACCEPTED DROP** |
| `ciudad` | `ciudad` | Kept |
| `calle_numero` | — | **ACCEPTED DROP** |
| `email` | `email` | Kept |
| — | `emailConfirm` | **NEW** (brief) |
| `posicion_empresa` | `posicionEmpresa` (+ `posicionOtro` when Otro) | Kept; Estudiante removed; Propietario label shortened |
| `area_responsabilidad` | `areaResponsabilidad` | Kept (same options) |
| `sector_industria` | — | **ACCEPTED DROP** |
| `num_empleados` | — | **ACCEPTED DROP** |
| `decisiones_compra` | — | **ACCEPTED DROP** |
| `presupuesto` | — | **ACCEPTED DROP** |
| `tiempo_inversion` | — | **ACCEPTED DROP** |
| `productos_interes` | `productosInteres` | Kept (same options) |
| `politica` checkbox | — | **ACCEPTED DROP** (not in new brief) |
| talleres / ponencias | — | N/A (absent legacy & new) |

---

## ACCEPTED DROPS (match new brief)

These legacy fields/sections are intentionally absent from `EmpresaForm` / `EmpresaDto` and are treated as **ACCEPTED DROPS**, not failures:

1. **Apellido materno** (`apellido_materno`)
2. **Lada país** (`lada_pais`)
3. **País** (`pais`)
4. **Código postal / CP** (`codigo_postal`)
5. **Calle y número** (`calle_numero`)
6. **Sector de la industria** (`sector_industria`, max 2)
7. **Número de empleados** (`num_empleados`)
8. **Participación en decisiones de compra** (`decisiones_compra`)
9. **Presupuesto de inversión** (`presupuesto`)
10. **Cuándo planeas invertir** (`tiempo_inversion`)
11. **Política de privacidad** checkbox (`politica`)
12. **Estudiante / Practicante** as a posición option (explicit brief removal)

---

## Intentional label / UX deltas (not FAILs)

| Item | Note |
|---|---|
| Posición “Propietario…” | Legacy: `Propietario/ Director/ Socio/ Director General` → New: `Propietario / director / socio` (simplified; still no Estudiante). |
| Option order | Área / productos order in shared ≠ legacy grid pairing; **set equality** holds. |
| Wizard UX | Legacy was single-page POST; new is multi-step with review + badge preview (brief). |
| Gabor | New stack uses `BrandMark` → `/brand/gabor-logo.svg` on page header, review, confirm, and badge header. |

---

## Soft notes (not requirement FAILs)

- `EmpresaDto` validates presence/types but does **not** `@IsIn()` against `POSICION_EMPRESA` / `AREA_RESPONSABILIDAD` / `PRODUCTOS_INTERES` — API can accept free-text values outside the shared lists if a client bypasses the form.
- Frontend phone check is “required” only; DTO enforces `^[0-9]{10}$` — mismatch possible until client-side pattern is added.
- Controller duplicates option arrays locally (comment: boot without shared dist) — currently in sync with `packages/shared`; drift risk if only one side is updated.
- Photo sheets not in repo: if physical photos differ from legacy HTML / shared lists, re-verify labels against those assets.

---

## Verdict

| Area | Result |
|---|---|
| Brief requirements (1–6) | **ALL PASS** |
| Legacy survey / address / budget fields | **ACCEPTED DROPS** |
| Deploy | **Not performed** (audit only) |
