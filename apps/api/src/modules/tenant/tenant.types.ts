export interface TenantThemeView {
  id: string;
  organizationId: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  wordmarkLogoUrl: string | null;
  displayName: string | null;
  wordmark: string | null;
  supportEmail: string | null;
  panelTitle: string | null;
  boxofficeTitle: string | null;
  adminSubtitle: string | null;
  boxofficeSubtitle: string | null;
  description: string | null;
  emailPlaceholder: string | null;
  footerTemplate: string | null;
  dataBrand: string | null;
  themeColor: string | null;
  printHeader: string | null;
  printTagline: string | null;
  heroMode: string | null;
  eventTemplate: string | null;
  featureFlags: unknown;
  subdomain: string | null;
  customDomain: string | null;
}

export interface ResolvedTenant {
  id: string;
  name: string;
  slug: string;
  /** Arte del evento (portada del login y la tienda). */
  bannerUrl: string | null;
  tenantTheme: TenantThemeView | null;
}

export interface TenantCurrentResponse {
  id: string;
  name: string;
  slug: string;
  coverUrl: string | null;
  theme: TenantThemeView | null;
}
