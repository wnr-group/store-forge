import { DEFAULT_LOOK, LOOK_TINT, isLookId, type LookId } from "../looks";
import { themeToCssVars, type ThemeSettings } from "./theme-css";

/**
 * Turns a store's theme settings into the inline style of the storefront wrapper.
 *
 * Two kinds of variable are set, only inside the wrapper, so the dashboard and every other page keep their own look:
 *  - `--sf-*`: the validated tokens from `themeToCssVars` (page width, fonts, weights, spacing).
 *  - the app's own design tokens (`--primary`, `--background`, `--foreground`, `--border`, `--radius`...) that the
 *    sections already use through Tailwind classes such as `bg-primary`, so one theme change restyles every section.
 * Every value passes through `themeToCssVars`' checks first (hex colours, bounded numbers, closed font list), so a
 * stored document can never inject arbitrary CSS.
 */

const HEX = /^#[0-9a-f]{6}$/;

/** Black or white, whichever reads better on `hex` (WCAG relative luminance). */
export function readableOn(hex: string): string {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  return luminance > 0.4 ? "#111111" : "#ffffff";
}

/** How colourful a hex colour is, 0 (grey/black/white) to 1. */
function chroma(hex: string): number {
  const c = [0, 1, 2].map((i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16));
  return (Math.max(...c) - Math.min(...c)) / 255;
}

/** Darkens a hex colour by `amount` (0 to 1), for hover states. */
export function darken(hex: string, amount = 0.12): string {
  const part = (i: number) =>
    Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - amount))
      .toString(16)
      .padStart(2, "0");
  return `#${part(0)}${part(1)}${part(2)}`;
}

/** WCAG contrast ratio of two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const channel = (i: number) => {
      const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Mixes `hex` towards `toward` by `amount` (0 to 1). */
function mix(hex: string, toward: string, amount: number): string {
  const part = (i: number) => {
    const from = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    const to = parseInt(toward.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(from + (to - from) * amount).toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(1)}${part(2)}`;
}

/**
 * The colour of the dark bands (announcement bar, hero overlay, footer). It is the primary whenever the primary is dark, which
 * is how every theme has always drawn them. On a palette whose primary is light (a dark storefront with a bright button
 * colour) a band in the primary would carry unreadable text, so it becomes a deep shade of the secondary instead.
 */
export function inverseOf(primary: string, secondary: string | undefined): string {
  if (readableOn(primary) === "#ffffff") return primary;
  if (secondary && HEX.test(secondary)) return mix(secondary, "#000000", 0.55);
  return "#111111";
}

/**
 * `secondary` as TEXT on the page: itself when it reads on the background (contrast 4.5), otherwise nudged towards the
 * text colour until it does. A palette whose secondary is a dark band colour on a dark page stays legible.
 */
export function secondaryInkOf(secondary: string, background: string, text: string): string {
  if (contrastRatio(secondary, background) >= 4.5) return secondary;
  for (let step = 1; step <= 10; step += 1) {
    const candidate = mix(secondary, text, step / 10);
    if (contrastRatio(candidate, background) >= 4.5) return candidate;
  }
  return text;
}

/** Accepts the stored theme document (`{ settings }`) or just its settings. */
export function themeSettingsOf(theme: unknown): ThemeSettings | null {
  if (!theme || typeof theme !== "object") return null;
  const t = theme as { settings?: unknown };
  const settings = t.settings && typeof t.settings === "object" ? t.settings : theme;
  return settings as ThemeSettings;
}

/** The picture shapes a merchant can give every product card. `theme` leaves each theme's own shape alone. */
export const CARD_RATIOS = { square: "1 / 1", portrait: "4 / 5", tall: "3 / 4", landscape: "4 / 3" } as const;
export type CardRatio = keyof typeof CARD_RATIOS;
export const isCardRatio = (v: unknown): v is CardRatio => typeof v === "string" && Object.prototype.hasOwnProperty.call(CARD_RATIOS, v);

/**
 * One rule that gives the picture of every product card the shape the merchant chose, in every theme (each look draws its own
 * cards, with its own shape, but all of them mark the card with `data-sf-card` and size the picture with an `aspect-` class). Empty
 * unless a shape was chosen, so a store that chose nothing is drawn exactly as before.
 */
export function cardRatioCss(theme: unknown): string {
  const choice = themeSettingsOf(theme)?.layout?.cardImageRatio;
  return isCardRatio(choice) ? `[data-sf-card] [class*="aspect-"]{aspect-ratio:${CARD_RATIOS[choice]}!important}` : "";
}

/** How many product columns a grid has on phones and on tablets, when the merchant chose (`theme` keeps each theme's own). */
export const GRID_COLUMN_CHOICES = { mobile: ["1", "2", "3"], tablet: ["2", "3", "4"] } as const;

/**
 * Product grids with the number of columns the merchant chose for phones and tablets. Every look draws its grid as a list of
 * product cards (`data-sf-card`), so one rule per device reaches them all. Empty unless a number was chosen.
 */
export function gridColumnsCss(theme: unknown): string {
  const layout = themeSettingsOf(theme)?.layout as Record<string, unknown> | undefined;
  const one = (value: unknown, allowed: readonly string[], query: string) =>
    typeof value === "string" && allowed.includes(value) ? `@media ${query}{ul:has([data-sf-card]),ol:has([data-sf-card]){grid-template-columns:repeat(${value},minmax(0,1fr))!important}}` : "";
  return one(layout?.gridColumnsTablet, GRID_COLUMN_CHOICES.tablet, "(min-width:768px) and (max-width:1279px)") + one(layout?.gridColumnsMobile, GRID_COLUMN_CHOICES.mobile, "(max-width:767px)");
}

/** CSS custom properties for one element's `style`; empty when there is no usable theme. */
export function themeToStyle(theme: unknown): Record<string, string> {
  const settings = themeSettingsOf(theme);
  if (!settings) return {};
  const style: Record<string, string> = {};

  for (const line of themeToCssVars(settings).split("\n")) {
    const match = /^(--sf-[a-z-]+): (.+);$/.exec(line.trim());
    if (match) style[match[1]] = match[2];
  }

  const color = (key: string) => style[`--sf-color-${key}`];
  const set = (name: string, value: string | undefined) => {
    if (value) style[name] = value;
  };
  const primary = color("primary");
  if (primary && HEX.test(primary)) {
    set("--primary", primary);
    set("--primary-hover", darken(primary));
    set("--primary-foreground", readableOn(primary));
    set("--ring", primary);
  }
  // The colour picture placeholders are tinted with: the primary, unless that is near-black or grey, then the accent.
  const accentHex = color("accent");
  const preferred = LOOK_TINT[lookOf(theme)] === "secondary" ? color("secondary") : undefined;
  const tint = preferred && HEX.test(preferred) ? preferred : primary && HEX.test(primary) && (chroma(primary) > 0.25 || !(accentHex && HEX.test(accentHex))) ? primary : accentHex && HEX.test(accentHex) ? accentHex : primary;
  if (tint && HEX.test(tint)) set("--tint", tint);
  const secondary = color("secondary");
  if (secondary && HEX.test(secondary)) {
    set("--secondary", secondary);
    set("--secondary-foreground", readableOn(secondary));
  }
  const background = color("background");
  if (background) {
    set("--background", background);
    set("--card", background);
  }
  const text = color("text");
  if (text) {
    set("--foreground", text);
    set("--card-foreground", text);
  }
  // Neutral panels (image wells, quiet bands) are a whisper of the text colour over the background, so they stay warm on a
  // warm theme and cool on a cool one instead of the app's fixed grey.
  if (background && text) {
    set("--muted", "color-mix(in srgb, var(--foreground) 5%, var(--background))");
    set("--surface", "color-mix(in srgb, var(--tint, var(--foreground)) 7%, var(--background))");
    // Secondary text stays readable on any palette: 68% of the text colour over the background.
    set("--muted-foreground", "color-mix(in srgb, var(--foreground) 68%, var(--background))");
  } else {
    set("--muted-foreground", color("muted"));
  }
  set("--border", color("border"));
  set("--input", color("border"));
  const accent = color("accent");
  if (accent && HEX.test(accent)) {
    set("--accent", accent);
    set("--accent-foreground", readableOn(accent));
  }
  // Derived colours the sport look reads (`--inverse`, `--secondary-ink`, `--on-accent`). Each equals what the look used before
  // whenever the palette already works, so only a palette that did not (a dark storefront) changes.
  if (primary && HEX.test(primary)) {
    const inverse = inverseOf(primary, secondary);
    set("--inverse", inverse);
    set("--inverse-foreground", readableOn(inverse));
    if (accent && HEX.test(accent)) set("--on-accent", contrastRatio(primary, accent) >= 4.5 ? primary : readableOn(accent));
  }
  if (secondary && HEX.test(secondary) && background && HEX.test(background) && text && HEX.test(text)) {
    set("--secondary-ink", secondaryInkOf(secondary, background, text));
  }
  const radius = style["--sf-button-radius"];
  if (radius) set("--radius", radius);

  return style;
}

/** True when a store has a usable theme. Stores without one keep the markup of their built-in template. */
export const hasTheme = (theme: unknown): boolean => Object.keys(themeToStyle(theme)).length > 0;

/** Freshly (grocery) is the only catalogue theme with 12px button corners; its header gets the two-tier, search-first layout. */
export function isGroceryTheme(theme: unknown): boolean {
  const ts = themeSettingsOf(theme) as { buttons?: { radius?: number } } | null;
  return ts?.buttons?.radius === 12;
}

/** Haven (home & furniture) is the only catalogue theme with 4px button corners; its header gets the centred-brand layout. */
export function isHomeTheme(theme: unknown): boolean {
  const ts = themeSettingsOf(theme) as { buttons?: { radius?: number } } | null;
  return ts?.buttons?.radius === 4;
}

/** Atelier is the only theme with square buttons (radius 0); sections use this to give it their editorial presentation. Fonts are not part of the test, so tenants can change them freely. */
export function isEditorialTheme(theme: unknown): boolean {
  const ts = themeSettingsOf(theme) as { buttons?: { radius?: number } } | null;
  return ts?.buttons?.radius === 0;
}

/**
 * Whether the store lets shoppers browse its categories (`settings.layout.categoryNavigation`). Only exactly `true` counts:
 * a missing, malformed or unknown value keeps the storefront as it was before the setting existed.
 */
export function categoryNavigationEnabled(theme: unknown): boolean {
  return themeSettingsOf(theme)?.layout?.categoryNavigation === true;
}

/**
 * The storefront look a theme asks for (`settings.brand.look`). Anything missing or unknown is the standard look, so a
 * stored document can never select a look that does not exist.
 */
export function lookOf(theme: unknown): LookId {
  const look = themeSettingsOf(theme)?.brand?.look;
  return isLookId(look) ? look : DEFAULT_LOOK;
}
