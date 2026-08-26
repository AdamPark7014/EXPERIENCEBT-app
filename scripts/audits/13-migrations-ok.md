# 13 — Prisma migrations OK

**Scope:** `apps/api/prisma/migrations/` vs `schema.prisma`.  
**Mode:** audit only — **no deploy**.

## Verdict: **PASS**

Migrations exist, are valid PostgreSQL, and together match the current `Registration` model (including `legacyPayload` + `RegistrationKind`).

| Migration | Role |
|---|---|
| `20260731000000_init` | Creates `registrations` + uuid / confirmationToken uniques + `(email, kind)` index |
| `20260731010000_legacy_numeric_id` | Adds nullable `legacyNumericId` + unique `(kind, legacyNumericId)` |
| `20260731020000_legacy_payload_and_kind_enum` | Adds `legacyPayload` JSONB, converts `kind` → `RegistrationKind` enum, indexes `(kind, confirmado)` + `(createdAt)` |

`migration_lock.toml` provider: `postgresql`.

See also `30-schema-professional.md` for legacy soft-field rationale.

## Checks

- Schema validates (`prisma validate`).
- `prisma migrate diff --from-empty --to-schema-datamodel` matches init + legacy column/index (no drift).
- Split is intentional: base table first; legacy scan PK added second (required before `import-legacy`).

## Status command (local)

```bash
npm run migrate:status
```

Runs `prisma migrate status` against `apps/api/prisma/schema.prisma` from the repo root (loads root `.env`). Reports pending vs applied; does not apply or deploy.
