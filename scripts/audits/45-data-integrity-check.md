# 45 — Data integrity check (live droplet)

**Date:** 2026-07-31  
**Host:** `root@147.182.128.128` → `/opt/registro-eventos-app`  
**Compose:** `docker-compose.prod-live.yml` + `.env.prod`  
**Rule:** Never `docker compose down -v`; never delete postgres/certbot volumes or `/root/backups`.

## Verdict: **PASS**

Delicate data was **not** wiped. Only Nest code/UI/brand assets were updated and containers recreated (volumes preserved).

## Postgres volume

| Check | Result |
|-------|--------|
| Volume `registro_staging_pg` present | Yes |
| Total `registrations` | **101** (includes prior cutover/smoke rows) |
| Rows with `legacyNumericId` | **31** (matches ~31 legacy expectation) |
| Volume wipe during deploy | No (`up -d` / container recreate only) |

## Backups (`/root/backups/registro/`)

| Asset | Status |
|-------|--------|
| DB dumps (`*.dump`) | Present (3+) |
| Flask tree tars | Present |
| Elisa PDF rescue paths | **1449** files under `*gafetes_elisa*` (includes rescue copies; original rescue target was ≥724) |
| Certbot volumes | `sistema-registro-eventos_certbot_etc` / `_var` intact |

## Secrets presence (masked — no full values)

| Key | Status |
|-----|--------|
| `API_KEYY` | PRESENT (len 89) |
| `BREVO_SENDER_EMAIL` | PRESENT (`myticket@experiencebt.com.mx`) |
| `BREVO_SENDER_NAME` | PRESENT |
| `POSTGRES_PASSWORD` | PRESENT |
| `SECRET_KEY` | PRESENT |
| `DATABASE_URL` | PRESENT |
| `ALLOW_NEW_REGISTRATIONS` | set `false` |
| `REGISTRATIONS_OPEN` | set `false` |
| `NEXT_PUBLIC_ALLOW_NEW_REGISTRATIONS` | set `false` |

## Issued PDFs / media

- Gafetes volume `registro_staging_gafetes` still present.
- Backup Elisa PDFs untouched under `/root/backups/registro/`.

## Notes

- Total row count > 31 because Nest cutover/smoke registrations exist alongside the 31 legacy IDs.
- Kill-switch deploy verified count **unchanged** across blocked POST attempts (101 → 101).
