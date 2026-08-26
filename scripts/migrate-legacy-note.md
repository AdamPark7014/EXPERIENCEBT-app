# Legacy cutover note

## Keep until cutover

Do **not** remove or rewrite the old Flask stack while the new monorepo is still being validated:

- `backend/` — Flask API, gafetes images, env tokens, QR/export scripts
- `frontend/` — static HTML registration / scan pages
- `css/` — legacy stylesheets

These folders stay in the repo root until production cutover is confirmed.

## New stack

Active development targets:

- `apps/web` — Next.js frontend
- `apps/api` — NestJS API + mail worker
- `packages/shared` — shared types and form options
- `infra/` — Docker / Nginx

## Protected assets (do not delete or modify)

When migrating or cleaning the tree, leave these untouched:

- `backend/gafetes/` — badge / gafete images
- `backend/.env` — live API keys and tokens (copy values into root `.env` manually; never commit)
- `gafetes_guardados/` — generated PDF badges

## Import legacy rows into `registrations`

Copy data from the old Flask tables into the new `registrations` table **without dropping** those tables:

| Legacy table | `kind` |
|---|---|
| `Registro_Empresarios` | `empresa` |
| `Registro_Alumnos` | `estudiante` |
| `Registro_elisaCarrillo` | `elisa` |

From `apps/api` (requires `DATABASE_URL` in the monorepo root `.env`):

```bash
# Preview counts only — no writes
npm run prisma:import-legacy -- --dry-run

# Perform the import (skips duplicates by email+kind)
npm run prisma:import-legacy
```

Script: `apps/api/prisma/import-legacy.ts`. Re-running is safe: existing `(email, kind)` and `(kind, legacyNumericId)` pairs are skipped.

**CRITICAL:** import stores each row’s old integer PK in `legacyNumericId` so printed Flask badges (`EMPRESARIO-{id}`, `ALUMNO-{id}`, `ELISA_CARRILLO-{id}`, bare digits) remain scannable. Apply migration `20260731010000_legacy_numeric_id` before importing. See `scripts/audits/07-db-migration.md`.

Also apply `20260731020000_legacy_payload_and_kind_enum` so import can write `legacyPayload` (dropped empresa CRM/address fields + alumno multi-email leftovers) and so `kind` is the `RegistrationKind` enum. See `scripts/audits/30-schema-professional.md`.

```bash
# After migrate deploy — fill legacyPayload on rows imported before the JSON column existed
npm run prisma:import-legacy -- --backfill-payload --dry-run
npm run prisma:import-legacy -- --backfill-payload
```

### Backfill `legacyNumericId` on earlier imports

If rows were imported before `legacyNumericId` existed (column is `NULL`), re-match them against the legacy tables by **email + kind** and fill the PK + legacy `qrPayload`:

```bash
# Preview counts only — no writes
npm run prisma:backfill-legacy -- --dry-run

# Apply updates (skips when no legacy match or (kind, legacyNumericId) already taken)
npm run prisma:backfill-legacy
```

Script: `apps/api/prisma/backfill-legacy-ids.ts`. Safe to re-run: only targets rows with `legacyNumericId IS NULL`.

## After cutover

Once `apps/*` is live and verified:

1. Move Flask/HTML/CSS into `legacy/` (or archive).
2. Retire the old process from deployment.
3. Keep protected asset paths mapped or migrated intentionally — never bulk-delete them.
