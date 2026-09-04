-- Personalized surface brand fields for platform "Nuevo cliente" wizard.
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "accentColor" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "wordmark" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "supportEmail" TEXT;
