-- AlterTable
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "estado" TEXT;
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "institucionEducativa" TEXT;
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "grado" TEXT;
