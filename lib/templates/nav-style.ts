/**
 * Navbar styles: the layouts a merchant can give the header of ANY theme with `settings.navStyle` on the header section.
 *
 * `theme` keeps the header the theme draws itself (every look has its own). The others are shared layouts drawn from the
 * theme's own colours, fonts and radius, so they fit whichever theme is chosen. Plain data (no React): the header's setting
 * descriptor reads it, and so the generated validation schema does.
 */
export const NAV_STYLE_IDS = ["theme", "pill", "scroll", "classic"] as const;
export type NavStyleId = (typeof NAV_STYLE_IDS)[number];

export const DEFAULT_NAV_STYLE: NavStyleId = "theme";

export const NAV_STYLE_LABELS: Record<NavStyleId, string> = {
  theme: "Theme's own",
  pill: "Pill menu",
  scroll: "Editorial, shrinks on scroll",
  classic: "Marketplace with search",
};

export const NAV_STYLE_HELP =
  "Theme's own keeps the header this theme comes with. Pill menu: logo, links in a rounded pill and a call-to-action button. Editorial: a centred logo over a ruled row of links that folds into one frosted bar as the page scrolls. Marketplace: logo, a wide search field and a cart button, over a strip of links.";

export function isNavStyleId(value: unknown): value is NavStyleId {
  return typeof value === "string" && (NAV_STYLE_IDS as readonly string[]).includes(value);
}

/** The chosen style of a header's settings; anything missing or unknown is the theme's own header. */
export function navStyleOf(settings: Record<string, unknown> | undefined): NavStyleId {
  const v = settings?.navStyle;
  return isNavStyleId(v) ? v : DEFAULT_NAV_STYLE;
}
