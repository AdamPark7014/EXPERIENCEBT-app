# 08 — Security audit (secrets & env)

**Scope:** NEW stack only — `apps/`, `packages/`, `infra/` (+ root Compose / `.gitignore` / `.env.example`).  
**Date:** 2026-07-30  
**Mode:** AUDIT ONLY — no deploy, no secret values printed below.

Legend: **PASS** · **WARN** · **FAIL** · **LEGACY** (out of new-stack scope; do not copy)

---

## Verdict

New application source under `apps/` and `packages/` does **not** hardcode production API keys, JWT/signing secrets, or cloud credentials. Secrets are intended to come from environment / Compose `.env`.

**Residual risk:** root Compose ships **legacy Postgres password as `${VAR:-…}` defaults** (and `.env.example` documents the same local default). That is intentional local continuity with the old server, but must be overridden before any shared or production host.

---

## 1. `.gitignore` & tracked secrets

| Check | Status | Notes |
|-------|--------|-------|
| `.env` ignored | **PASS** | `.gitignore` line 4: `.env` |
| `.env.local` ignored | **PASS** | `.gitignore` line 5 |
| Local `.env` not tracked | **PASS** | Present on disk for local use; `git check-ignore` confirms ignored; not in git index |
| `.env.example` | **PASS** | Template only; safe to commit (placeholders / empty `API_KEYY`) |
| PEM / key / credentials files in NEW tree | **PASS** | No `*.pem` / `*.key` / credential dumps under `apps/`, `packages/`, `infra/` |
| Live Brevo / cloud API keys in repo | **PASS** | No `sk_live`, `ghp_`, AWS `AKIA…`, private-key blocks, or non-empty `API_KEYY=` in NEW code |

---

## 2. NEW code (`apps/`, `packages/`)

| Area | Status | Evidence |
|------|--------|----------|
| Nest config via env | **PASS** | `ConfigModule.forRoot`; `API_KEYY`, `REDIS_URL`, `PUBLIC_APP_URL`, `WEB_ORIGIN`, `PORT` read from env — no literal API keys in TS |
| Prisma DB URL | **PASS** | `schema.prisma` → `env("DATABASE_URL")` only |
| Mail / Brevo | **PASS** | `mail.service.ts` / `worker.ts` use `API_KEYY` from env; empty key → log-only skip (no send) |
| Confirmation tokens | **PASS** | `common/tokens.ts` generates random tokens (crypto); not a static shared secret |
| Web | **PASS** | Only `NEXT_PUBLIC_API_URL` (public base URL); no server secrets in `apps/web` |
| `packages/shared` | **PASS** | Options/types only; no credentials |
| Seed / import scripts | **PASS** | `seed.ts` no-op; no hardcoded DB passwords in NEW scripts scanned |

**Note:** `SECRET_KEY` is wired in Compose / `.env.example` but **not referenced** in Nest `apps/api/src` yet (confirmation uses opaque random tokens, not HMAC of this key). Still treat it as a required production env var so it is not forgotten when signing is added.

---

## 3. Docker / infra — secrets via env

| Check | Status | Notes |
|-------|--------|-------|
| Runtime secrets from env | **PASS** | `docker-compose.yml` injects `DATABASE_URL`, `SECRET_KEY`, `API_KEYY`, `REDIS_URL`, Brevo sender vars from `${…}` / host `.env` |
| `SECRET_KEY` required in prod Compose | **PASS** | `${SECRET_KEY:?Set SECRET_KEY in .env}` — compose fails if unset (root compose) |
| Prod overlay | **PASS** | `infra/docker/docker-compose.prod.yml` — logging only; does not embed secrets |
| Nginx | **PASS** | `infra/nginx/default.conf` — no credentials; TLS paths are volume mounts |
| Build-time Prisma dummy URL | **WARN** | `infra/docker/Dockerfile.api` sets a **build-only** `DATABASE_URL` for `prisma generate` (`postgres:postgres@localhost…`). Not used as runtime secret; prefer a clearly fake placeholder (e.g. `postgresql://build:build@127.0.0.1:5432/prisma`) to avoid confusion |
| Legacy password as Compose default | **WARN** | Root `docker-compose.yml` / `docker-compose.dev.yml` default `POSTGRES_PASSWORD` and `DATABASE_URL` fallbacks to the **same password string as legacy Flask** when `.env` omits them. Documented for local continuity — **do not rely on this in production**; set strong `POSTGRES_PASSWORD` + matching `DATABASE_URL` in server `.env` |
| Dev `SECRET_KEY` fallback | **WARN** | `docker-compose.dev.yml` allows `${SECRET_KEY:-dev-secret-change-me}` — fine for local only; prod compose correctly requires explicit value |
| Docs | **PASS** | `infra/README.md` / cutover checklist tell operators to copy `.env.example` → `.env` and fill secrets |

---

## 4. `.env.example` hygiene

| Check | Status | Notes |
|-------|--------|-------|
| No live API keys | **PASS** | `API_KEYY=` empty |
| Placeholder signing secret | **PASS** | `SECRET_KEY=change-me-in-production` |
| Local DB password default | **WARN** | Example uses the legacy local Postgres password for continuity with Compose defaults; production block comments say to override with a strong password |
| Instructions | **PASS** | Header: never commit `.env` / production secrets |

---

## 5. Legacy debt (do **not** copy into Nest)

| Location | Issue | Status |
|----------|--------|--------|
| `backend/app.py` | Hardcoded `SECRET_KEY` string in source | **LEGACY** |
| `backend/app.py` | Hardcoded Postgres URI (user + password + host + DB) | **LEGACY** |
| `backend/tempCodeRunnerFile.py` | Hardcoded Postgres URI (variant user) | **LEGACY** |
| Legacy Brevo | `API_KEYY` loaded via `load_dotenv` from `backend/.env` (good pattern) — but app still has hardcoded DB/signing secrets above | **LEGACY** |

**Guidance:** New stack already reads Brevo via env (`API_KEYY`). Keep that pattern. Never port the Flask inline `SECRET_KEY` or SQLAlchemy URI literals into `apps/api`.

---

## 6. Related hardening (out of “hardcoded secrets” but noted)

| Item | Status | Notes |
|------|--------|-------|
| Scan / validate endpoints auth | **WARN** | `apps/api` scan routes: no API key / staff auth observed — acceptable only if network-restricted; not a secret leak, but open if exposed |
| Redis | **PASS** (local) | Default URL has no password; fine for Compose internal net; lock down if Redis is published |

---

## 7. Checklist summary

| # | Requirement | Result |
|---|-------------|--------|
| 1 | No hardcoded secrets in NEW `apps/` / `packages/` source | **PASS** |
| 2 | `.gitignore` includes `.env` | **PASS** |
| 3 | No live API keys committed | **PASS** |
| 4 | Docker runtime secrets via env | **PASS** (with **WARN** on legacy password Compose defaults) |
| 5 | Legacy Flask hardcoded secrets | **LEGACY** — note only; do not copy |

---

## 8. Recommended follow-ups (no deploy in this audit)

1. **Production `.env`:** always set strong unique `POSTGRES_PASSWORD`, matching `DATABASE_URL`, `SECRET_KEY`, and real `API_KEYY`; never ship with Compose password fallbacks.
2. **Optional cleanup:** replace Compose `${…:-legacy-password}` defaults with fail-if-unset (`:?`) for production profiles, keep weak defaults only under `docker-compose.dev.yml`.
3. **Dockerfile.api:** rename build-time `DATABASE_URL` to an obviously non-real placeholder.
4. **Do not** paste or re-commit values from `backend/app.py` into Nest or Compose as “real” production secrets.

---

*Audit complete. No deployment performed. Secret material omitted from this document by design.*
