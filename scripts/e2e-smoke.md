# E2E smoke test

Runs a full happy-path against a **local API** (no deploy / no remote prod): health check → estudiante registration → email confirmation → QR scan with field `code` → duplicate scan rejection → `modo: "salida"`.

## Prerequisites

1. Postgres + Redis available (Compose or local).
2. `.env` at repo root with at least:
   - `DATABASE_URL` — needed to load `confirmationToken` (not returned by the register API)
   - `PORT=4000` (or set `API_BASE_URL` when running the script)
   - `SCAN_API_KEY` — only if the API has it set; the script then sends `x-scan-key`
3. Dependencies installed and Prisma client generated:

```bash
npm install
npm run prisma:generate
```

4. API listening (worker optional for this smoke; mail enqueue may log/skip):

```bash
# From repo root — start DB/Redis if needed
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis

# Apply migrations once
npm run prisma:deploy

# Start API
npm run dev:api
```

API should respond at `http://localhost:4000/health`.

## Run

From the repo root (prefer `C:\dev\Registro-eventos-app` when that clone has `node_modules`):

```bash
node scripts/e2e-smoke.mjs
```

Optional env:

| Variable         | Default                     | Purpose                                      |
|------------------|-----------------------------|----------------------------------------------|
| `API_BASE_URL`   | `http://localhost:4000`     | API origin                                   |
| `DATABASE_URL`   | from `.env`                 | Prisma lookup for confirm token              |
| `SCAN_API_KEY`   | from `.env` (optional)      | Sent as `x-scan-key` when set                |
| `E2E_TIMEOUT_MS` | `10000`                     | Per-request timeout                          |

## Skip when API is down

If nothing is listening on `API_BASE_URL` (default `localhost:4000`), the script prints `SKIP [e2e-smoke]: …` and exits **0**. That is expected for local-only smoke — start `npm run dev:api` (and DB/Redis) when you want a real pass. Do **not** point this script at production.

## Expected output

On success (exit `0`):

```text
E2E smoke against http://localhost:4000
OK   [health] …
OK   [register] uuid=… email=…
OK   [token] from Prisma (confirmationToken)
OK   [confirm] …
OK   [scan] Entrada registrada
OK   [scan-dup] Ya registrado (entrada previa)
OK   [scan-salida] Salida registrada
E2E smoke passed.
```

On skip (exit `0`, API not up):

```text
E2E smoke against http://localhost:4000
SKIP [e2e-smoke]: API not reachable at http://localhost:4000 (connection refused). …
```

On failure after connect (exit `1`): a `FAIL [step]: …` line.

## What it exercises

1. `GET /health` — `ok: true` (DB up; Redis if configured)
2. `POST /api/registrations/estudiante` — unique email each run
3. `GET /api/registrations/confirm/:token` — token from response if present, else Prisma `confirmationToken`
4. `POST /api/scan` `{ "code": "<uuid>" }` — Nest `ScanDto` field is **`code`** (not `uuid` / `qr_data`); first entrada succeeds
5. Same body again — expects `ok: false` (duplicate entrada)
6. `POST /api/scan` `{ "code": "<uuid>", "modo": "salida" }` — salida after entrada(s) succeeds
