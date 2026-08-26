# 23 — Brand assets wired (Gabor / cartel / UI)

**Date:** 2026-07-31  
**Source trees:** `C:/dev/Registro-eventos-app` (preferred) + OneDrive mirror  
**Mode:** ASSETS + WIRE — **no deploy** · **do not delete** `backend/` / `frontend/` / `css/`

---

## Verdict

**PASS** — Irreplaceable badge cartel is in the Nest/Next scaffold and wired for PDF gafetes; UI wordmark path is live. Flask HTML/CSS had no static image refs.

---

## Inventory (legacy → new)

### Referenced by Flask badge PDFs

| Legacy path | Referenced in | New location(s) | Wired |
|-------------|----------------|-----------------|-------|
| `backend/GALA DE ESTELLAS.png` (2321×1654, ~2.4 MB) | `backend/app.py` → `crear_pdf_gafete` / `crear_pdf_gafete_elisa` | `apps/api/assets/badges/gala-de-estrellas.png` **and** `apps/web/public/brand/gala-de-estrellas.png` | Nest `BadgeService.generateSimplePdf` via `resolveBadgeAssetPath('gala-de-estrellas.png')`; web URL `/brand/gala-de-estrellas.png` |

Legacy folders **left intact** (not deleted).

### Present in `backend/` but **not referenced** by Flask/Nest code

| File | Notes |
|------|--------|
| `backend/imagen.jpg` (640×794) | No code references — left in `backend/` only |
| `backend/imagen1.png` (640×794) | No code references — left in `backend/` only |
| `backend/logo-nexara-lockup.png` | Nexara lockup, not Gabor — left in `backend/` only |

### Flask `frontend/` + `css/`

| Check | Result |
|-------|--------|
| `<img>` / `url(...)` image assets | **None** — forms use solid CSS colors only |
| Logo / cartel CSS backgrounds | **None** |

### New UI / mail / badge code

| Consumer | Path / behavior | Status |
|----------|-----------------|--------|
| `BrandMark.tsx` | `/brand/gabor-logo.svg` | **Wired** (home, forms, confirm, boleto, `BadgePreview`) |
| `apps/web/public/brand/gabor-logo.svg` | Scaffold wordmark SVG | **Present** |
| `BadgePreview.tsx` | Uses `BrandMark` (no direct file path) | **OK** |
| `badge.service.ts` | Embeds cartel PNG in optional PDF; text “GABOR” fallback | **Wired** |
| Mail HTML (`mail.service.ts`) | CSS text “GABOR” header (no external/SVG logo) | **Intentional** — many clients mishandle SVG; QR remains data-URL |
| `Dockerfile.api` | `COPY apps/api/assets` into runner | **Wired** |

---

## Paths (canonical)

```text
apps/web/public/brand/gabor-logo.svg          →  /brand/gabor-logo.svg
apps/web/public/brand/gala-de-estrellas.png   →  /brand/gala-de-estrellas.png
apps/api/assets/badges/gala-de-estrellas.png  →  BadgeService PDF (runtime resolve)
```

Resolver candidates (`resolveBadgeAssetPath`):

1. `<api>/dist/../assets/badges/<file>` (local `node dist/…`)
2. one level further up (layout variants)
3. `cwd/assets/badges/<file>`
4. `cwd/apps/api/assets/badges/<file>` (monorepo root cwd)

---

## Smoke (local, no deploy)

| Check | Result |
|-------|--------|
| Cartel exists under `apps/api/assets/badges/` | **OK** |
| `BadgeService.generateSimplePdf` produces PDF with cartel (~2.3 MB) | **OK** |
| API `tsc --noEmit` | **OK** |
| Deploy | **Not run** (per scope) |

---

## Gaps / follow-ups (non-blocking)

1. **Official Gabor bitmap logo** — repo only has the scaffold SVG wordmark; no official PNG was found in Flask. Replace `gabor-logo.svg` in place if marketing supplies a final mark (keep the same filename so `BrandMark` stays unchanged).
2. **Email logo** — keep text wordmark unless a small **PNG** (not SVG) is added under `/brand/` and linked via `PUBLIC_APP_URL`.
3. **Orphan backend images** (`imagen*`, `logo-nexara-*`) — archive/decide post-cutover; do not delete until cutover GO.

---

## Sync

Changes applied on `C:/dev/Registro-eventos-app` and mirrored to the OneDrive tree for:

- `apps/api/assets/badges/*`
- `apps/web/public/brand/*`
- `apps/api/src/badges/badge.service.ts`
- `infra/docker/Dockerfile.api`
- this audit file
