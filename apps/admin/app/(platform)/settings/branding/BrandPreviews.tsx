'use client';

import {
  DEFAULT_CLIENT_BRAND,
  getEventTemplate,
  type EventTemplateId,
  type HeroModeId,
} from '@boletera/shared';
import { Badge } from '@boletera/ui';
import {
  STOREFRONT_FONT,
  TICKET_DISPLAY_FONT,
  type DerivedPalette,
} from './branding-utils';
import styles from './branding.module.scss';

export type PreviewSurface = 'storefront' | 'manager' | 'taquilla';

type BrandPreviewsProps = {
  surface: PreviewSurface;
  palette: DerivedPalette;
  subdomain: string;
  logoUrl: string;
  logoBroken: boolean;
  onLogoError: () => void;
  customDomain?: string | null;
  wordmark: string;
  displayName: string;
  adminSubtitle: string;
  boxofficeSubtitle: string;
  supportEmail: string;
  heroMode: HeroModeId;
  eventTemplate: EventTemplateId;
};

function BrandMark({
  subdomain,
  logoUrl,
  logoBroken,
  onLogoError,
  className,
  wordmark,
}: {
  subdomain: string;
  logoUrl: string;
  logoBroken: boolean;
  onLogoError: () => void;
  className?: string;
  wordmark?: string;
}) {
  if (logoUrl && !logoBroken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote / data URL from organizer
      <img className={className} src={logoUrl} alt="" onError={onLogoError} />
    );
  }
  if (wordmark) {
    return <span className={styles.logoFallback}>{wordmark.slice(0, 18)}</span>;
  }
  return (
    <span className={styles.logoFallback} aria-hidden="true">
      {(subdomain || 'B').slice(0, 1).toUpperCase()}
    </span>
  );
}

function heroBackground(mode: HeroModeId, palette: DerivedPalette): string {
  switch (mode) {
    case 'light':
      return `linear-gradient(160deg, ${palette.secondary} 0%, #ffffff 70%)`;
    case 'immersive':
      return `linear-gradient(165deg, #000 0%, ${palette.primary} 55%, ${palette.accent}33 100%)`;
    case 'minimal':
      return palette.secondary;
    case 'dark':
    default:
      return `linear-gradient(180deg, ${palette.primary} 0%, #111 100%)`;
  }
}

export function BrandPreviews({
  surface,
  palette,
  subdomain,
  logoUrl,
  logoBroken,
  onLogoError,
  customDomain,
  wordmark,
  displayName,
  adminSubtitle,
  boxofficeSubtitle,
  supportEmail,
  heroMode,
  eventTemplate,
}: BrandPreviewsProps) {
  const host =
    customDomain?.trim() || `${(subdomain || 'demo').toLowerCase()}.experiencebt.com.mx`;
  const brandName = displayName || wordmark || subdomain || 'tu-marca';
  const mark = wordmark || brandName.toUpperCase();
  const pack = getEventTemplate(eventTemplate);
  const onDark = heroMode === 'light' ? palette.primary : '#f5f5f5';

  if (surface === 'manager') {
    return (
      <div
        className={styles.chromeShell}
        style={{
          fontFamily: STOREFRONT_FONT,
          ['--chrome-bg' as string]: palette.primary,
          ['--chrome-fg' as string]: palette.onPrimary,
          ['--chrome-accent' as string]: palette.accent,
        }}
        aria-label="Vista previa manager"
      >
        <div className={styles.chromeSidebar}>
          <BrandMark
            subdomain={subdomain}
            logoUrl={logoUrl}
            logoBroken={logoBroken}
            onLogoError={onLogoError}
            wordmark={mark}
            className={styles.chromeLogo}
          />
          <p className={styles.chromeWordmark}>{mark}</p>
          <p className={styles.chromeSub}>{adminSubtitle}</p>
          <ul className={styles.chromeNav}>
            <li className={styles.chromeNavActive}>Dashboard</li>
            <li>Eventos</li>
            <li>Marca</li>
          </ul>
        </div>
        <div className={styles.chromeMain}>
          <header className={styles.chromeTop}>
            <span>{brandName}</span>
            <Badge tone="neutral" variant="soft" size="sm">
              manager
            </Badge>
          </header>
          <p className={styles.chromeBody}>
            Chrome del panel · accent {palette.accent}. Soporte:{' '}
            {supportEmail || 'hola@experiencebt.com.mx'}
          </p>
        </div>
      </div>
    );
  }

  if (surface === 'taquilla') {
    return (
      <div
        className={styles.taquillaShell}
        style={{
          fontFamily: STOREFRONT_FONT,
          background: palette.primary,
          color: palette.onPrimary,
          borderColor: palette.accent,
        }}
        aria-label="Vista previa taquilla"
      >
        <div className={styles.taquillaHead}>
          <BrandMark
            subdomain={subdomain}
            logoUrl={logoUrl}
            logoBroken={logoBroken}
            onLogoError={onLogoError}
            wordmark={mark}
            className={styles.taquillaLogo}
          />
          <div>
            <p className={styles.taquillaWordmark}>{mark}</p>
            <p className={styles.taquillaSub}>{boxofficeSubtitle.toUpperCase()}</p>
          </div>
        </div>
        <div className={styles.taquillaBody}>
          <span
            className={styles.taquillaBtn}
            style={{ background: palette.accent, color: '#0a0a0a' }}
          >
            Nueva venta
          </span>
          <span className={styles.taquillaMuted}>POS · {host}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.previewShell}
      style={{ fontFamily: STOREFRONT_FONT }}
      aria-label="Vista previa del storefront"
    >
      <div
        className={styles.heroPreview}
        style={{
          background: heroBackground(heroMode, palette),
          color: onDark,
        }}
      >
        <div className={styles.previewBrand}>
          <BrandMark
            subdomain={subdomain}
            logoUrl={logoUrl}
            logoBroken={logoBroken}
            onLogoError={onLogoError}
            wordmark={mark}
            className={styles.logo}
          />
          <div>
            <p className={styles.previewName}>{mark}</p>
            <p className={styles.previewHost}>{host}</p>
          </div>
        </div>
        <p className={styles.heroTagline}>{pack.tagline}</p>
        <span
          className={styles.previewCta}
          style={{ background: palette.accent, color: '#0a0a0a' }}
        >
          {pack.storefrontHints.ctaLabel}
        </span>
      </div>
      <div className={styles.previewBody}>
        <div className={styles.previewCard}>
          <div className={styles.previewCardHead}>
            <h3>{pack.eventTitle}</h3>
            <Badge tone="info" variant="soft" size="sm">
              {pack.storefrontHints.scheduleLabel}
            </Badge>
          </div>
          <p>{pack.storefrontHints.accessNote}</p>
          <div className={styles.previewActions}>
            <span
              className={styles.previewPrimaryBtn}
              style={{ background: palette.primary, color: palette.onPrimary }}
            >
              {pack.storefrontHints.ctaLabel}
            </span>
            <span
              className={styles.previewGhostBtn}
              style={{ color: palette.accent, borderColor: palette.accent }}
            >
              {pack.storefrontHints.hoursLabel}
            </span>
          </div>
        </div>
        <div className={styles.tokenGrid} aria-label="Tokens aplicados">
          {(
            [
              ['Primary', palette.primary],
              ['Secundario', palette.secondary],
              ['Accent', palette.accent || DEFAULT_CLIENT_BRAND.accentColor],
            ] as const
          ).map(([label, hex]) => (
            <div key={label} className={styles.token}>
              <span className={styles.tokenLabel}>{label}</span>
              <span
                className={styles.tokenSwatch}
                style={{ background: hex }}
                aria-hidden="true"
              />
              <span className={styles.tokenValue}>{hex}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Keep ticket/email helpers available for future tabs (font tokens). */
export const _ticketFont = TICKET_DISPLAY_FONT;
