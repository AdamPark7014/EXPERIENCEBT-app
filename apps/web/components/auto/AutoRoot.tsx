import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import {
  autoThemeTokens,
  inferScene,
  type AutoScene,
  type StorefrontPage,
} from "@boletera/shared";
import type { PublicStorefront } from "@/lib/tenant-page";
import { SceneGlyph } from "./AutoScenes";
import styles from "./AutoHome.module.scss";

/** Rutas del sitio de un evento armado desde el panel (Adam, 14-12-2026: sitio de varias rutas, no una landing). */
export const AUTO_ROUTES = [
  { key: "inicio", href: "/", label: "Inicio" },
  { key: "evento", href: "/evento", label: "El evento" },
  { key: "llegar", href: "/como-llegar", label: "Cómo llegar" },
  { key: "preguntas", href: "/preguntas", label: "Preguntas" },
] as const;
export type AutoRouteKey = (typeof AUTO_ROUTES)[number]["key"];

/** Escena ilustrada: la que eligió la IA o, en páginas de antes, la que se deduce del evento. */
export function autoScene(
  sf: PublicStorefront,
  page: StorefrontPage,
): AutoScene {
  return (
    page.theme.scene ??
    inferScene(
      [
        sf.facts.eventName,
        page.hero.titleLight,
        page.hero.titleBold,
        page.hero.intro,
      ].join(" "),
    )
  );
}

/** Nombre del menú cuando no hay logo: corto, completo y sin MAYÚSCULAS largas (`mayusculas-largas`). */
export function autoWordmark(sf: PublicStorefront): string {
  const { facts, brand } = sf;
  const raw =
    brand.wordmark ||
    (facts.eventName.length <= 20 || !brand.name
      ? facts.eventName
      : brand.name);
  if (raw.length > 16 && raw === raw.toLocaleUpperCase("es-MX")) {
    return raw.toLocaleLowerCase("es-MX") ===
      facts.eventName.toLocaleLowerCase("es-MX")
      ? facts.eventName
      : raw
          .toLocaleLowerCase("es-MX")
          .replace(
            /(^|\s)(\p{L})/gu,
            (_, sp: string, ch: string) => sp + ch.toLocaleUpperCase("es-MX"),
          );
  }
  return raw;
}

/**
 * Títulos de sección en mayúsculas (par «festiva») solo si TODOS son cortos: el
 * capataz marca `mayusculas-largas` arriba de 24 letras, y «TODO» en mayúsculas se
 * lee como nota de programador. Si uno no cabe, toda la página va en frase.
 */
function titleCase(page: StorefrontPage): "frase" | undefined {
  const titles = page.sections
    .map((s) => ("title" in s ? s.title : ""))
    .filter(Boolean);
  return titles.some((t) => t.length > 24 || /(^|\s)todo(\s|$)/i.test(t))
    ? "frase"
    : undefined;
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
  children: ReactNode;
}) {
  const { brand } = sf;
  const tokens = autoThemeTokens(
    {
      primary: brand.primary,
      secondary: brand.secondary,
      accent: brand.accent,
    },
    page.theme.surface,
  );
  const wordmark = autoWordmark(sf);
  const scene = autoScene(sf, page);
  // El pie y lo global usan --font-heading/--font-body: con otro par se cambian en <body> para que la
  // página entera use dos familias (regla `canon-familias`).
  const pairVars = (
    {
      elegante: "elegant",
      moderna: "modern",
      urbana: "urban",
      editorial: "editorial",
      festiva: null,
    } as const
  )[page.theme.fontPair];
  const q = preview ? `?preview=${encodeURIComponent(preview)}` : "";
  const links = [
    ...AUTO_ROUTES.filter((r) => r.key !== "inicio").map((r) => ({
      href: `${r.href}${q}`,
      label: r.label,
      current: r.key === active,
    })),
    ...extraNav.map((x) => ({ ...x, current: false })),
  ];
  return (
    <div
      className={styles.root}
      data-fonts={page.theme.fontPair}
      data-case={titleCase(page)}
      data-surface={page.theme.surface}
      style={tokens as CSSProperties}
    >
      {pairVars ? (
        <style>{`body:not(#ebt-auto){--font-heading:var(--font-${pairVars}-heading);--font-body:var(--font-${pairVars}-body)}`}</style>
      ) : null}
      {sf.preview ? (
        <p className={styles.previewBar} role="status">
          Vista previa: así se verá al publicar. Solo la ve quien tiene esta
          liga.
        </p>
      ) : null}
      <a
        className={styles.skipLink}
        href={active === "inicio" ? "#boletos" : "#contenido"}
      >
        {active === "inicio" ? "Saltar a boletos" : "Saltar al contenido"}
      </a>

      <header className={styles.top}>
        <nav className={styles.nav} aria-label="Principal">
          <Link href={`/${q}`} className={styles.navBrand}>
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoUrl}
                alt={wordmark}
                className={styles.navLogo}
                height={44}
              />
            ) : (
              <>
                <span className={styles.navEmblem} aria-hidden="true">
                  <SceneGlyph scene={scene} />
                </span>
                <span className={styles.navWord} title={wordmark}>
                  {wordmark}
                </span>
              </>
            )}
          </Link>
          <ul className={styles.navLinks}>
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={l.current ? "page" : undefined}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/boletos" className={styles.navCta}>
            {salesOpen ? "Comprar boletos" : "Boletos"}
          </Link>
        </nav>
      </header>
      {/* Teléfono y tableta: las rutas van en una tira bajo la barra (sin menú escondido: se ven todas). */}
      <nav
        className={styles.navTabs}
        aria-label="Secciones del sitio"
        data-scroll-x
      >
        <Link
          href={`/${q}`}
          aria-current={active === "inicio" ? "page" : undefined}
        >
          Inicio
        </Link>
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={l.current ? "page" : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
