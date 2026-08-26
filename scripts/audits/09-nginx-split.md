# Audit 09 — Nginx API / Web path split

**Date:** 2026-07-30  
**Scope:** `infra/nginx/default.conf`, scanner client path, Next rewrites  
**Deploy:** not performed (config + audit only)

## Problem

If nginx sends **all** `/escanear`, `/confirmar`, or `/validar` to Nest:

- Next pages (`apps/web/app/escanear`, `confirmar/[token]`, `validar`, …) never render.
- The scanner UI breaks behind the reverse proxy.

If nginx sends **everything** to Next:

- Primary UI scan via `POST /api/scan` still works (nginx `/api/` → Nest).
- Legacy devices that **POST** `/escanear` or `/validar` hit Next and fail (405 / HTML), because Nest still owns those legacy endpoints and Next has no App Router POST handler that can coexist cleanly with `page.tsx`.

## Ideal ownership

| Path | Owner | Notes |
|------|--------|--------|
| `/api/*` | Nest | Registrations, confirm API, scan |
| `/registro_*` | Nest | Legacy form POST aliases |
| `/health`, `/docs` | Nest | Health + Swagger (`/docs-json` included via `docs` prefix) |
| `GET /escanear`, `GET /validar`, `GET /validar/*` | Next | Scanner / validate UI |
| `POST /escanear`, `POST /validar` | Nest | Legacy scan POSTs via `limit_except` |
| `/confirmar*`, `/empresarios`, … | Next | UI pages |
| Scan POST from UI | Nest via `/api/scan` | Preferred path; ScannerPanel already uses this |

## Findings

### Nginx (before first fix)

`infra/nginx/default.conf` proxied these prefixes to `api_upstream`:

- `/api` — correct
- `/registro_` — correct
- `/health`, `/docs` — correct
- `/confirmar` — **wrong** (Next owns confirm landings; API is `/api/registrations/confirm/:token`)
- `/escanear` — **wrong** for GET (Next owns scanner page)
- `/validar` — **wrong** for GET (Next owns `/validar` + `/validar/[uuid]`)

### Nginx (after removing UI paths from API)

Sending **all** methods for `/escanear` and `/validar` to Next fixed GET pages but broke legacy **POST** `/escanear` → Nest.

### ScannerPanel

`apps/web/components/scanner/ScannerPanel.tsx` calls:

```ts
postJson<ScanApiResult>('/scan', { code });
```

`apps/web/lib/api.ts` resolves browser calls with base `/api`, so the request is:

**`POST /api/scan`** → Nest `@Post('api/scan')` in `scan.controller.ts`.

No frontend change required. No Next route handler / proxy under `/escanear` needed for the current UI.

### Next local rewrites

`apps/web/next.config.js` already rewrites `/api/:path*` → `$NEXT_PUBLIC_API_URL/api/:path*` for local/dev when the browser talks to Next on `:3000`. Behind production nginx, `/api/` is terminated at nginx and never needs the Next rewrite.

### Nest legacy routes

Nest still exposes `GET|POST /escanear`, `GET|POST /validar`, `GET /validar/:uuid`, `GET /confirmar/:token` for legacy/direct API access. Production browser GETs for `/escanear` and `/validar*` go to Next; POSTs to exact `/escanear` and `/validar` are routed back to Nest via `limit_except`.

## Fix applied

Updated `infra/nginx/default.conf`:

1. `location /api/` + `location = /api` → `api_upstream`
2. `location ~ ^/(registro_|health|docs)` → `api_upstream`
3. **`location = /escanear`** with `limit_except GET HEAD` → POST/etc to `api_upstream`; GET/HEAD to `web_upstream`
4. **`location = /validar`** with the same `limit_except` pattern (optional but mirrored for legacy POSTs)
5. `location /` → `web_upstream` (covers `GET /validar/<uuid>`, `/confirmar*`, etc.)

Why not Next `app/escanear/route.ts`? App Router cannot cleanly serve both `page.tsx` (GET UI) and a Route Handler for the same segment without awkward workarounds. Method split at nginx is the Nest+Next-friendly approach.

### nginx alpine `limit_except` constraint (cutover safety)

nginx alpine rejects `proxy_http_version` / `proxy_set_header` inside `limit_except` (only `proxy_pass` is allowed there). Production `default.conf` now mirrors the working `staging.conf` pattern: shared `proxy_*` headers at the **location** level; `limit_except` contains **only** `proxy_pass http://api_upstream`; outer `proxy_pass` goes to `web_upstream`. Synced in both workspaces. No deploy from this note.

## Verification checklist (manual; do not deploy from this audit)

- [ ] `GET /escanear` returns Next scanner HTML (not Nest JSON `{ ok, ready }`)
- [ ] `POST /escanear` with legacy body (`code` / `qr_input` / `qr_data`) → Nest `ScanResult` (not Next HTML)
- [ ] Scanner submit → `POST /api/scan` with `{ "code": "…" }` → Nest `ScanResult`
- [ ] `GET /confirmar/<token>` renders Next confirm page; page calls `GET /api/registrations/confirm/<token>`
- [ ] `GET /validar` returns Next UI; `POST /validar` → Nest
- [ ] `GET /validar/<uuid>` renders Next + auto-scan via `/api/scan`
- [ ] `POST /registro_empresario` (legacy) still hits Nest
- [ ] `GET /health` and `GET /docs` hit Nest
- [ ] Local: Next rewrite still proxies `/api/*` to Nest when nginx is not in front

## Residual risk

- Devices that still POST to `/escanear` or `/validar` now reach Nest again (mitigated by `limit_except`). Prefer migrating them to `/api/scan`.
- `limit_except` only covers exact `= /escanear` and `= /validar`; other methods (PUT/DELETE/…) also go to Nest — acceptable for these endpoints.
- Confirm landings remain Next-only on all methods; confirm API stays under `/api/registrations/confirm/:token`.
