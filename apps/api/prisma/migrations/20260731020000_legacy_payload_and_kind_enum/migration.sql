-- Professional schema harden:
-- 1) Soft-preserve dropped legacy empresa CRM/address fields (+ provenance) as JSON.
-- 2) Constrain `kind` to the closed RegistrationKind set.
-- 3) Add indexes for confirmation filters and chronological listing.

-- CreateEnum
CREATE TYPE "RegistrationKind" AS ENUM ('empresa', 'estudiante', 'elisa');

-- Soft metadata bag (nullable; new Nest rows leave NULL)
ALTER TABLE "registrations" ADD COLUMN "legacyPayload" JSONB;

-- kind: TEXT → enum (existing rows must already be empresa|estudiante|elisa)
ALTER TABLE "registrations"
  ALTER COLUMN "kind" TYPE "RegistrationKind"
  USING ("kind"::"RegistrationKind");

-- CreateIndex
CREATE INDEX "registrations_kind_confirmado_idx" ON "registrations"("kind", "confirmado");

-- CreateIndex
CREATE INDEX "registrations_createdAt_idx" ON "registrations"("createdAt");
