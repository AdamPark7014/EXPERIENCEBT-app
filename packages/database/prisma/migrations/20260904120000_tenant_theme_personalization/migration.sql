-- Ultra-personalization fields on TenantTheme (all nullable / optional → backward compatible).
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "displayName" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "wordmark" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "accentColor" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "wordmarkLogoUrl" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "panelTitle" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "boxofficeTitle" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "adminSubtitle" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "boxofficeSubtitle" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "emailPlaceholder" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "supportEmail" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "footerTemplate" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "dataBrand" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "themeColor" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "printHeader" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "printTagline" TEXT;
ALTER TABLE "TenantTheme" ADD COLUMN IF NOT EXISTS "featureFlags" JSONB;
