import { AbreSola } from '@/components/AperturaVenta';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { autoThemeTokens, inferScene, papelesDeColor, tokensDeColor, type AutoScene, type StorefrontPage } from '@boletera/shared';
import type { PublicStorefront } from '@/lib/tenant-page';
import { FONT_PAIR_VARS } from '@/lib/auto-brand-css';
import { TrackingPixels } from '@/components/storefront/TrackingPixels';
import { formatPrice } from '@/lib/event-config';
import { Logotipo } from './Logotipo';
import { Filas } from './Filas';
import { BarraCompra, BarraSobreArte, MenuRutas } from './BarraRutas';
import styles from './AutoRoot.module.scss';

/** Rutas del sitio de un evento armado desde el panel (Adam, 14-12-2026: sitio de varias rutas, no una landing). */
export const AUTO_ROUTES = [
  { key: 'inicio', href: '/', label: 'Inicio' },
  { key: 'evento', href: '/evento', label: 'El evento' },
  { key: 'llegar', href: '/como-llegar', label: 'Cómo llegar' },
  { key: 'preguntas', href: '/preguntas', label: 'Preguntas' },
] as const;
export type AutoRouteKey = (typeof AUTO_ROUTES)[number]['key'];

/** Escena ilustrada: la que eligió la IA o, en páginas de antes, la que se deduce del evento. */
export function autoScene(sf: PublicStorefront, page: StorefrontPage): AutoScene {
  return page.theme.scene ?? inferScene(sf.facts.eventName, [page.hero.titleLight, page.hero.titleBold, page.hero.intro].join(' '), sf.facts.venue?.name);
}

/** Nombre del menú cuando no hay logo: corto, completo y sin MAYÚSCULAS largas (`mayusculas-largas`). */
export function autoWordmark(sf: PublicStorefront): string {
  const { facts, brand } = sf;
  const raw = brand.wordmark || (facts.eventName.length <= 20 || !brand.name ? facts.eventName : brand.name);
  if (raw.length > 16 && raw === raw.toLocaleUpperCase('es-MX')) {
    return raw.toLocaleLowerCase('es-MX') === facts.eventName.toLocaleLowerCase('es-MX')
      ? facts.eventName
      : raw.toLocaleLowerCase('es-MX').replace(/(^|\s)(\p{L})/gu, (_, sp: string, ch: string) => sp + ch.toLocaleUpperCase('es-MX'));
  }
  return raw;
}

/**
 * Títulos de sección en mayúsculas (par «festiva») solo si TODOS son cortos: el
 * capataz marca `mayusculas-largas` arriba de 24 letras, y «TODO» en mayúsculas se
 * lee como nota de programador. Si uno no cabe, toda la página va en frase.
 */
function titleCase(page: StorefrontPage, conMapa: boolean): 'frase' | undefined {
  const titles = page.sections.map((s) => ('title' in s ? s.title : '')).filter(Boolean);
  // El recinto trae su propio título («Elige desde dónde lo vives»), que tampoco cabe en mayúsculas.
  return conMapa || titles.some((t) => t.length > 24 || /(^|\s)todo(\s|$)/i.test(t)) ? 'frase' : undefined;
}

/**
 * Marco común de todas las rutas del sitio del evento: colores y letras de la marca, barra con el
 * menú de rutas y el botón de boletos. La portada y las rutas interiores se ven como un solo sitio.
 */
export function AutoRoot({
  sf,
  page,
  salesOpen,
  active,
  preview = null,
  extraNav = [],
  sobreArte = false,
  abreMapa = false,
  desde,
  ctaEnPortada = false,
  children,
}: {
  sf: PublicStorefront;
  page: StorefrontPage;
  salesOpen: boolean;
  active: AutoRouteKey;
  /** Ficha en borrador: las ligas del menú conservan `?preview=` para revisar todo el sitio antes de publicar. */
  preview?: string | null;
  /** Ligas propias de la ruta (p. ej. «Mapa» en la portada de un evento con zonas). */
  extraNav?: { href: string; label: string }[];
  /** La portada llega hasta arriba y el menú va encima, transparente. */
  sobreArte?: boolean;
  /** El botón fijo del teléfono abre el recinto (portada con mapa) en vez de ir directo a la compra. */
  abreMapa?: boolean;
  /** Precio más bajo a la venta; sin él sale de los boletos del evento. */
  desde?: number | null;
  /** La portada ya trae el botón de compra en el teléfono: la barra fija espera a que salga de la vista. */
  ctaEnPortada?: boolean;
  children: ReactNode;
}) {
  const { brand } = sf;
  const wordmark = autoWordmark(sf);
  const scene = autoScene(sf, page);
  const { surface } = page.theme;
  const papeles = sf.papeles ?? papelesDeColor(brand, [], scene, surface);
  const tokens = {
    ...autoThemeTokens({ primary: brand.primary, secondary: brand.secondary, accent: brand.accent }, surface),
    ...tokensDeColor(papeles, surface),
  };
  // El pie y lo global usan --font-heading/--font-body: con otro par se cambian en <body> para que la
  // página entera use dos familias (regla `canon-familias`).
  const pairVars = FONT_PAIR_VARS[page.theme.fontPair];
  const q = preview ? `?preview=${encodeURIComponent(preview)}` : '';
  const precios = desde != null ? [desde] : sf.facts.offers.filter((o) => o.available).map((o) => o.price);
  // Sin venta abierta /boletos no vende nada: los botones llevan a los precios de la portada.
  const pronto = !salesOpen && Boolean(sf.pronto) && !abreMapa;
  const irABoletos = pronto ? `/${q}#${page.sections.find((x) => x.type === 'tickets')?.id ?? 'boletos'}` : '/boletos';
  const links = [
    ...extraNav.map((x) => ({ ...x, current: false })),
    ...AUTO_ROUTES.filter((r) => r.key !== 'inicio').map((r) => ({
      href: `${r.href}${q}`,
      label: r.label,
      current: r.key === active,
    })),
    { href: '/recuperar', label: 'Mis boletos', current: false },
  ];
  return (
    <div
      className={styles.root}
      data-tienda=""
      data-fonts={page.theme.fontPair}
      data-case={titleCase(page, abreMapa)}
      data-surface={page.theme.surface}
      style={tokens as CSSProperties}
    >
      {pairVars ? (
        <style>{`body:not(#ebt-auto){--font-heading:var(--font-${pairVars}-heading);--font-body:var(--font-${pairVars}-body)}`}</style>
      ) : null}
      {/* Píxeles del promotor en todas las rutas del sitio; la vista previa no se mide. */}
      {sf.preview ? null : <TrackingPixels tracking={sf.tracking} />}
      {sf.preview ? (
        <p className={styles.previewBar} role="status">
          Vista previa: así se verá al publicar. Solo la ve quien tiene esta liga.
        </p>
      ) : null}
      <a className={styles.skipLink} href={active === 'inicio' ? (abreMapa ? '#mapa' : '#boletos') : '#contenido'}>
        {active === 'inicio' ? 'Saltar a boletos' : 'Saltar al contenido'}
      </a>

      <BarraSobreArte className={styles.top} sobreArte={sobreArte}>
        <nav className={styles.nav} aria-label="Principal">
          <Link href={`/${q}`} className={styles.navBrand}>
            {brand.logotipo ? (
              <Logotipo receta={brand.logotipo} papeles={papeles} />
            ) : brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logoUrl} alt={wordmark} className={styles.navLogo} height={44} />
            ) : (
              <span className={styles.navWord}>{wordmark}</span>
            )}
          </Link>
          <ul className={styles.navLinks}>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={l.current ? 'page' : undefined}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={irABoletos} className={styles.navCta}>
            Boletos
          </Link>
          <MenuRutas nombre={wordmark} links={[{ href: `/${q}`, label: 'Inicio', current: active === 'inicio' }, ...links, { href: '/login', label: 'Entrar', current: false }]} />
        </nav>
      </BarraSobreArte>
      {sf.preview ? null : <AbreSola cambio={sf.cambio} />}
      {children}
      <Filas />
      <BarraCompra
        desde={precios.length ? formatPrice(Math.min(...precios)) : null}
        etiqueta={abreMapa ? 'Elegir lugar' : salesOpen ? 'Comprar' : pronto ? 'Ver precios' : 'Ver boletos'}
        abreMapa={abreMapa}
        href={irABoletos}
        trasCabecera={active !== 'inicio' || ctaEnPortada}
      />
    </div>
  );
}
