# 46 — Email / QR / confirm parity (dry-run + live smoke)

**Date:** 2026-07-31  
**Live:** https://experiencebt.com.mx  
**Constraint:** Do **not** create new boletos while coordinating QR resend / aforo.

## Verdict: **PASS** (flows intact; new inserts blocked)

## Code flow (Nest parity with legacy)

1. **Register** → `POST /api/registrations/{empresa|estudiante|elisa}`  
   - Now gated by `ALLOW_NEW_REGISTRATIONS` / `REGISTRATIONS_OPEN` (default **false**).  
   - Returns **403** with Spanish message *before* any Prisma `create`.
2. **Confirm email** → `GET /api/registrations/confirm/:token` (+ legacy `/confirmar`, `/confirmar_generico`)  
   - Marks `confirmado=true` and enqueues **badge** mail (QR/gafete).  
   - Already-confirmed returns success + redirect to `/boleto/:uuid` without re-insert.
3. **Badge/QR email** → BullMQ worker `registration-mail` job `badge` via Brevo (`API_KEYY`).
4. **Boleto UI** → `/boleto/[uuid]` + `GET /api/registrations/:uuid/badge`.
5. **Scan** → `POST /api/scan` with body `{ "code": "...", "modo": "entrada"|"salida" }`.

## Brevo config

| Check | Result |
|-------|--------|
| `.env.prod` `API_KEYY` | PRESENT (len 89) |
| `BREVO_SENDER_EMAIL` / `NAME` | Present in env + api/worker containers |
| `mail.service.ts` reads `API_KEYY`, `BREVO_SENDER_*` | Yes |
| Non-destructive `GET https://api.brevo.com/v3/account` | **HTTP 200** (connectivity OK) |

## Live smokes (2026-07-31)

| Check | Result |
|-------|--------|
| `GET /health` | `{"ok":true,"db":true,"redis":true}` |
| Home / brand PNG / cartel / form fotos | HTTP 200; home shows Gabor PNG + cartel + “Registro cerrado” |
| `GET /api/registrations/status` | `{"open":false,...}` |
| `POST .../empresa` & `.../estudiante` as `ad.pozo.ont@gmail.com` | **403** closed; DB count unchanged |
| Existing confirm/boleto/badge | HTTP 200 (`alreadyConfirmed` path OK) |
| Scan `code=UUID` entrada | Success (`Entrada registrada`) |
| Scan legacy `EMPRESARIO-1` | Endpoint OK; business response “Registro no confirmado” (not a transport failure) |
| Email to `ad.pozo.ont@gmail.com` | **Not sent** — no existing row for that address; no admin resend endpoint; kill-switch forbids create |

## Emails sent during this pass

**None.** No new registration; no existing `ad.pozo.ont@gmail.com` ticket to resend.

## Re-enable registrations later

1. In `/opt/registro-eventos-app/.env.prod` set:
   - `ALLOW_NEW_REGISTRATIONS=true`
   - `REGISTRATIONS_OPEN=true` (optional alias)
   - `NEXT_PUBLIC_ALLOW_NEW_REGISTRATIONS=true`
2. Rebuild/recreate **api** (+ worker) and **web** (web flag is build-time):
   ```bash
   cd /opt/registro-eventos-app
   docker compose -f docker-compose.prod-live.yml --env-file .env.prod build api web
   docker compose -f docker-compose.prod-live.yml --env-file .env.prod up -d api worker web
   ```
3. Confirm `GET /api/registrations/status` → `{"open":true}`.

## Gaps / notes

- No public HTTP admin “resend QR” route yet; resend for an existing id requires enqueueing BullMQ `badge` job (ops) or adding a guarded admin endpoint later.
- Prefer field name `code` (not legacy `codigo`) for Nest scan DTO.
