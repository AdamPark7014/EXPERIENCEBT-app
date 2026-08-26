-- Preserve ability to validate printed badges that encode the old integer PK.
-- Old QR payloads: "EMPRESARIO-{id}", "ALUMNO-{id}", "ELISA_CARRILLO-{id}", or bare digits.

ALTER TABLE "registrations" ADD COLUMN "legacyNumericId" INTEGER;

-- Unique per kind; NULLs (new registrations) are allowed multiple times in Postgres.
CREATE UNIQUE INDEX "registrations_kind_legacyNumericId_key" ON "registrations"("kind", "legacyNumericId");
