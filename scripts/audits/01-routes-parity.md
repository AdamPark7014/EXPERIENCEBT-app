# Audit 01 — Routes parity (legacy Flask → Nest + Next)

**Scope:** `backend/app.py` routes vs `apps/api` controllers + `apps/web` pages.  
**Mode:** AUDIT ONLY — no deploy.  
**Standard:** Be harsh. Same path + same method is not enough if production nginx or response shape breaks the legacy contract. Missing = FAIL.

**Sources checked**

| Layer | Path |
| --- | --- |
| Legacy | `backend/app.py` (Flask `static_folder='../css'`, `template_folder='../frontend'`) |
| API | `apps/api/src/registrations/registrations.controller.ts`, `apps/api/src/scan/scan.controller.ts` |
| Web | `apps/web/app/**/page.tsx` |
| Edge | `infra/nginx/default.conf` |

---

## Verdict

**Not cutover-ready for drop-in URL parity.** Registration GET pages mostly exist in Next, but nginx routes confirmation and scanner paths to Nest (JSON), so the matching Next UIs never reach the browser. Legacy POSTs that returned HTML and Zebra `modo=salida` are not equivalent. Static CSS paths from the Flask era are gone.

**Score (required rows):** 1 PASS · 4 PARTIAL · 6 FAIL

---

## Nginx split (mandatory note)

Nginx **must** route:

- **Pages (HTML/UI)** → Next (`web:3000`)
- **API posts / JSON APIs** → Nest (`api:4000`)

**Current `infra/nginx/default.conf` violates that for confirm + scan UIs:**

| Prefix | Proxied to | Problem |
| --- | --- | --- |
| `/api/` | Nest | Correct for modern JSON API |
| `^/registro_` | Nest | Correct for legacy POST aliases |
| `/confirmar` | Nest | **Steals** Next pages `/confirmar/[token]` and `/confirmar_generico/[token]` (prefix match). Browser gets Nest JSON, not ConfirmLanding UI. |
| `/escanear` | Nest | **Steals** Next page `/escanear`. GET returns `{ ok: true, ready: true }` — not a scanner UI. |
| `/validar` | Nest | **Steals** Next `/validar` and `/validar/[uuid]` (out of required table, same class of bug). |
| `/` (fallback) | Next | Correct for `/`, `/empresarios`, `/eventoelisa`, `/estudiantes`, `/alumnos` |

Until nginx is split (e.g. `POST /escanear` → Nest, `GET /escanear` → Next; confirm GETs → Next which then calls `/api/registrations/confirm/:token`), several “equivalents” below are dead in production.

---

## Parity table

| Legacy route | Method | New equivalent | Status | Notes |
| --- | --- | --- | --- | --- |
| `/` | GET | Next `apps/web/app/page.tsx` | **FAIL** | Legacy rendered `alumnos.html` (student registration form + DB list). New `/` is a marketing hub linking to `/empresarios` and `/estudiantes`. Path reused for a different product. Student form lives at `/estudiantes` (and `/alumnos` → redirect only). Not path-equivalent. |
| `/empresarios` | GET | Next `apps/web/app/empresarios/page.tsx` | **PARTIAL** | Same path exists and is Next-served (nginx `/` → web). Form/fields are a redesign (posición, área, productos) vs legacy `frontend/empresarios.html` (apellido materno, lada, país, CP, calle). Not a drop-in UI clone; route presence only. |
| `/eventoelisa` | GET | Next `apps/web/app/eventoelisa/page.tsx` | **PASS** | Same path, Next page posts to modern `POST /api/registrations/elisa`. Nginx does not intercept this prefix. Closest clean page win. |
| `/registro_eventlisa` | POST | Nest `POST /registro_eventlisa` (+ modern `POST /api/registrations/elisa`) | **PARTIAL** | Legacy alias exists on Nest; maps `cp`/`codigo_postal`. Returns **JSON** (`{ ok, message, uuid }`), not legacy HTML success/error blocks. Old `eventoelisa.html` form `action="/registro_eventlisa"` expecting HTML is broken. New SPA path is OK. |
| `/registro_alumno` | POST | Nest `POST /registro_alumno` (+ `POST /api/registrations/estudiante`) | **PARTIAL** | Alias exists; maps `email`/`correo`. JSON not HTML. New estudiante wizard requires apellido + teléfono; bare legacy form (`nombre`+`email` only) no longer matches the modern contract. |
| `/confirmar/:token` | GET | Nest `GET /confirmar/:token` **and** Next `apps/web/app/confirmar/[token]/page.tsx` | **FAIL** | Dual implementation, zero production UI. Nginx `location /confirmar` → Nest only → Next ConfirmLanding **never served**. Nest returns JSON, not legacy HTML confirmation pages. ConfirmLanding itself calls `/api/registrations/confirm/:token` (correct pattern) but never runs behind current nginx. Mail worker also does not clearly emit classic confirm-link emails matching this route. |
| `/registro_empresario` | POST | Nest `POST /registro_empresario` (+ `POST /api/registrations/empresa`) | **PARTIAL** | Alias present; nginx `^/registro_` → Nest is correct. Payload schema diverges hard from legacy form fields. Response is JSON, not `"¡Registro recibido…"` HTML. Drop-in `empresarios.html` POST is not equivalent. |
| `/confirmar_generico/:token` | GET | Nest `GET /confirmar_generico/:token` **and** Next `apps/web/app/confirmar_generico/[token]/page.tsx` | **FAIL** | Same as `/confirmar`: nginx prefix `/confirmar` also captures `/confirmar_generico/...` → Nest JSON. Next alias page unreachable. Legacy returned branded HTML; Nest returns API JSON. |
| `/escanear` | GET | Nest `GET /escanear` **and** Next `apps/web/app/escanear/page.tsx` | **FAIL** | Legacy returned full Zebra HTML (entrada/salida + autofocus input). Nest without `?code=` returns `{ ok: true, ready: true }` — **not** a UI. nginx sends GET to Nest, so Next `ScannerPanel` is unreachable in prod. |
| `/escanear` | POST | Nest `POST /escanear` (+ modern `POST /api/scan`) | **FAIL** | Nest accepts `qr_data` / `qr_input` / `code` and returns JSON `ScanResult`. Legacy returned full HTML result + beep script and supported **`modo=entrada|salida`**. New `ScanService` only does entrada-style increment; **no salida**. Not a Zebra drop-in. |
| Static CSS (`css/stylealum.css`, `styleempre.css`, `styleelisa.css`) | GET | Next SCSS modules (`*.module.scss`, `globals.scss`); **no** public `/css/*` | **FAIL** | Flask `static_folder='../css'` (typically `/static/...`). Templates also link `../css/style*.css` → browser `/css/...`. Neither `/static/` nor `/css/` is served by Nest, Next `public/`, or nginx. Legacy stylesheet URLs are dead. New UI is self-contained SCSS only — fine for Next pages, **fail** for legacy static parity. |

---

## Related gaps (not in required rows, still blocking)

| Item | Status | Notes |
| --- | --- | --- |
| `/validar`, `/validar/:uuid` (Next) | **FAIL in prod** | Pages exist; nginx `/validar` → Nest. QR payloads built as `{PUBLIC_APP_URL}/validar/{uuid}` will hit Nest JSON, not the Next auto-scan page. |
| Modern API surface | N/A (new) | `POST /api/registrations/{empresa,estudiante,elisa}`, `GET /api/registrations/confirm/:token`, `POST\|GET /api/scan`, `GET /health`, `/docs` — correct Nest targets if nginx keeps `/api/` on API. |
| `/alumnos` | Redirect only | Next redirects → `/estudiantes`. Soft legacy alias; does not restore `/` semantics. |
| `/registro-empresa` | Redirect only | → `/empresarios`. Not a legacy Flask route. |

---

## What would be required for PASS on FAILs

1. **Nginx:** GET page routes (`/confirmar`, `/confirmar_generico`, `/escanear`, `/validar`) → Next; POST (and optional `?code=` API) for scan/registration → Nest; keep `/api/` and `/registro_*` on Nest.
2. **`/`:** Either restore student registration at `/` or deliberately accept break and document redirect `/` → `/estudiantes` (still FAIL vs legacy until decided).
3. **`POST /escanear`:** Restore `modo=salida` (or document permanent removal) and decide HTML vs JSON clients.
4. **Static CSS:** Either ship `apps/web/public/css/*.css` (or nginx alias) for any leftover links, or confirm zero external consumers and mark as intentional break.
5. **Confirm emails:** Links must hit the **Next** confirm pages (or Nest must return HTML), not raw JSON.

---

## File map (quick reference)

```
Legacy GET  /                 → FAIL  Next marketing home
Legacy GET  /empresarios      → PARTIAL  Next wizard
Legacy GET  /eventoelisa      → PASS    Next page
Legacy POST /registro_eventlisa → PARTIAL  Nest alias (JSON)
Legacy POST /registro_alumno    → PARTIAL  Nest alias (JSON)
Legacy GET  /confirmar/:token   → FAIL    nginx→Nest JSON; Next orphaned
Legacy POST /registro_empresario→ PARTIAL  Nest alias (JSON / schema drift)
Legacy GET  /confirmar_generico/:token → FAIL  nginx→Nest JSON; Next orphaned
Legacy GET  /escanear           → FAIL    nginx→Nest ready JSON; Next orphaned
Legacy POST /escanear           → FAIL    no salida; JSON not HTML
Legacy static css               → FAIL    no /css or /static assets
```
