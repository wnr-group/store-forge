import type { ComponentProps, CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { StoreLink } from "@/components/storefront/store-link";
import { safeUrl } from "@/lib/templates/engine/schema";
import { FONT_REGISTRY, isFontKey, type FontKey } from "@/lib/templates/engine/fonts";
import { cn } from "@/lib/utils";

/**
 * The store's logo as the header settings describe it: a picture ("image", the default, exactly what stores had before), the store's
 * name set as a wordmark ("text"), or both side by side ("both": a symbol next to the wordmark). Every theme header reads the same
 * settings through here and keeps its own look: a text logo starts from the theme's own wordmark styling, and only what the merchant
 * picked in the editor overrides it ("theme" means "leave it to the theme").
 */

export const LOGO_SIZES = { small: 18, medium: 24, large: 32, xlarge: 42 } as const;
export const LOGO_SPACING = { tight: "-0.03em", normal: "0em", wide: "0.08em", wider: "0.24em" } as const;
export const LOGO_WEIGHTS = ["400", "500", "600", "700", "800"] as const;
export const LOGO_CASES = ["none", "uppercase", "capitalize"] as const;
export const LOGO_ALIGNS = ["left", "center", "right"] as const;
export const LOGO_TYPES = ["image", "text", "both", "none"] as const;
export const LOGO_HIDE_ON = ["never", "mobile", "desktop"] as const;
export const LOGO_BOXES = ["none", "filled", "outline"] as const;

export type LogoConfig = {
  /** `none` draws no logo at all (the header keeps its other parts). */
  type: (typeof LOGO_TYPES)[number];
  /** Where the logo leads: the store's home unless the merchant chose another address. Always a checked address. */
  href: string;
  /** The logo picture's height in pixels; 0 leaves it to the theme. */
  height: number;
  /** A device the logo is left out on. */
  hideOn: (typeof LOGO_HIDE_ON)[number];
  /** The words of a text logo: the logo text, or the store's name when none was typed. */
  text: string;
  font: FontKey | "theme";
  size: keyof typeof LOGO_SIZES | "theme";
  weight: (typeof LOGO_WEIGHTS)[number] | "theme";
  spacing: keyof typeof LOGO_SPACING | "theme";
  textCase: (typeof LOGO_CASES)[number] | "theme";
  /** A colour the merchant chose, or null to keep the theme's. */
  color: string | null;
  align: (typeof LOGO_ALIGNS)[number];
  /** Image logo: a nudge up or down, in pixels. */
  offsetY: number;
  /** Image + text: which side the picture is on, and the space between the two, in pixels. */
  symbolSide: "left" | "right";
  gap: number;
  /** Text logo: set in a filled or an outlined box, like a brand plate. */
  box: (typeof LOGO_BOXES)[number];
  boxColor: string;
  /** A small raised mark after the text, such as ® or ™ (at most 4 characters). */
  badge: string;
};

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value: unknown): string | null => (typeof value === "string" && HEX.test(value) ? value : null);
const clamp = (value: unknown, min: number, max: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback);

/** Reads the logo settings of a header. Missing or odd values fall back to the defaults, so older documents render as before. */
export function readLogo(settings: Record<string, unknown> | undefined, storeName: string): LogoConfig {
  const s = settings ?? {};
  const typed = typeof s.logoText === "string" ? s.logoText.trim() : "";
  return {
    type: oneOf(s.logoType, LOGO_TYPES, "image"),
    href: (typeof s.logoLink === "string" && s.logoLink.trim() ? safeUrl(s.logoLink.trim()) : null) ?? "/",
    hideOn: oneOf(s.logoHideOn, LOGO_HIDE_ON, "never"),
    height: clamp(s.logoHeight, 0, 160, 0),
    text: typed || storeName,
    font: isFontKey(s.logoFont) ? s.logoFont : "theme",
    size: oneOf(s.logoSize, ["theme", "small", "medium", "large", "xlarge"] as const, "theme"),
    weight: oneOf(s.logoWeight, ["theme", ...LOGO_WEIGHTS] as const, "theme"),
    spacing: oneOf(s.logoSpacing, ["theme", "tight", "normal", "wide", "wider"] as const, "theme"),
    textCase: oneOf(s.logoCase, ["theme", ...LOGO_CASES] as const, "theme"),
    color: s.logoTint === "custom" ? hex(s.logoColor) : null,
    align: oneOf(s.logoAlign, LOGO_ALIGNS, "left"),
    offsetY: clamp(s.logoOffsetY, -24, 24, 0),
    symbolSide: s.logoSymbolSide === "right" ? "right" : "left",
    gap: clamp(s.logoGap, 0, 48, 12),
    box: oneOf(s.logoBox, LOGO_BOXES, "none"),
    boxColor: hex(s.logoBoxColor) ?? "#1b2a6b",
    badge: typeof s.logoBadge === "string" ? s.logoBadge.trim().slice(0, 4) : "",
  };
}

/** Phones get a smaller wordmark and desktop the full size, with a smooth change in between (no breakpoints, so it also holds in the device previews). */
export function fluidFontSize(px: number): string {
  const min = Math.round(px * 0.7 * 10) / 10;
  return `clamp(${min}px, calc(${min}px + (100vw - 390px) * ${((px - min) / 890).toFixed(5)}), ${px}px)`;
}

/** The inline style a merchant's choices add on top of the theme's own wordmark classes. Empty when everything is left to the theme. */
export function textLogoStyle(logo: LogoConfig): CSSProperties {
  const style: CSSProperties = {};
  if (logo.font !== "theme") {
    style.fontFamily = FONT_REGISTRY[logo.font].fontFamily;
    // A font the merchant picked is drawn upright, even when the theme's own wordmark is italic.
    style.fontStyle = "normal";
  }
  if (logo.size !== "theme") style.fontSize = fluidFontSize(LOGO_SIZES[logo.size]);
  if (logo.weight !== "theme") style.fontWeight = Number(logo.weight);
  if (logo.spacing !== "theme") style.letterSpacing = LOGO_SPACING[logo.spacing];
  if (logo.textCase !== "theme") style.textTransform = logo.textCase;
  if (logo.color) style.color = logo.color;
  return style;
}

/** Black or white, whichever reads better on `background` (a 6-digit hex colour). */
export function readableOn(background: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#111111" : "#ffffff";
}

/**
 * The store's name as a wordmark. `className` and `style` are the theme's own wordmark look; the editor's choices win over them. With a
 * box the words sit on a filled or outlined plate, and a badge (® or ™) is raised beside it.
 */
export function TextLogo({ logo, className, style }: { logo: LogoConfig; className?: string; style?: CSSProperties }) {
  const merged = { ...style, ...textLogoStyle(logo) };
  const boxed = logo.box !== "none";
  if (!boxed && !logo.badge) {
    return (
      <span className={cn("block max-w-full truncate leading-tight", className)} style={merged}>
        {logo.text}
      </span>
    );
  }
  // The plate carries the colour: on a filled plate the words are black or white unless the merchant chose a colour; on an outline, the plate colour.
  const plate: CSSProperties = boxed
    ? logo.box === "filled"
      ? { backgroundColor: logo.boxColor, color: logo.color ?? readableOn(logo.boxColor), padding: "0.3em 0.75em" }
      : { border: `1.5px solid ${logo.boxColor}`, color: logo.color ?? logo.boxColor, padding: "0.3em 0.75em" }
    : {};
  // On a plate the colour belongs to the plate; the badge keeps the theme's (or the chosen) colour either way.
  const wrapperStyle: CSSProperties = boxed ? { ...merged, color: logo.color ?? style?.color } : merged;
  return (
    <span className={cn("inline-flex max-w-full items-start leading-tight", className)} style={wrapperStyle}>
      <span className={cn("min-w-0 truncate", boxed && "rounded-[2px] leading-none")} style={plate}>
        {logo.text}
      </span>
      {logo.badge ? (
        <sup aria-hidden className="ml-1 shrink-0 font-normal not-italic leading-none" style={{ fontSize: "0.42em", letterSpacing: 0, textTransform: "none", marginTop: "0.1em" }}>
          {logo.badge}
        </sup>
      ) : null}
    </span>
  );
}

/** The inline style of an image logo: its width, where it sits in that width and a vertical nudge. Left (the default) leaves the picture at its natural width. */
export function imageLogoStyle(logo: LogoConfig, width: number): CSSProperties {
  const style: CSSProperties = logo.align === "left" ? { width: "auto", maxWidth: `${width}px` } : { width: `${width}px`, maxWidth: "100%", objectPosition: logo.align };
  if (logo.offsetY) style.transform = `translateY(${logo.offsetY}px)`;
  if (logo.height > 0) style.height = `${logo.height}px`;
  return style;
}

/**
 * A text logo, or a picture beside the text ("both"), in the theme's own sizes. The picture is the logo image the merchant chose (or
 * the store's logo); without one the text stands alone. The picture is decorative here because the text carries the name.
 */
export function LogoLockup({
  logo,
  src,
  width,
  imageClassName,
  textClassName,
  textStyle,
}: {
  logo: LogoConfig;
  src: string | null;
  width: number;
  imageClassName: string;
  textClassName?: string;
  textStyle?: CSSProperties;
}) {
  const text = <TextLogo logo={logo} className={textClassName} style={textStyle} />;
  if (logo.type !== "both" || !src) return text;
  const image = <Image src={src} alt="" width={width} height={48} className={cn("shrink-0", imageClassName)} style={imageLogoStyle(logo, width)} />;
  return (
    <span className="flex min-w-0 items-center" style={{ gap: `${logo.gap}px` }}>
      {logo.symbolSide === "left" ? image : null}
      {text}
      {logo.symbolSide === "right" ? image : null}
    </span>
  );
}

/** Tailwind's `md` is the tablet breakpoint (768px), the same line the editor's device previews use. */
const HIDE_ON = { never: "", mobile: "max-md:hidden", desktop: "md:hidden" } as const;

/**
 * The link around a header's logo, shared by every theme's header: the logo's own address, left out on the device the merchant chose,
 * and nothing at all when the logo is removed (an empty placeholder keeps a header's grid in place). The theme still decides how
 * the link looks (`className`) and what is inside it.
 */
export function LogoLink({ logo, className, children, ...rest }: { logo: LogoConfig; className?: string; children: ReactNode } & Omit<ComponentProps<typeof StoreLink>, "href" | "className" | "children">) {
  if (logo.type === "none") return <span aria-hidden />;
  return (
    <StoreLink data-sf-part="logo" href={logo.href} className={cn(className, HIDE_ON[logo.hideOn])} {...rest}>
      {children}
    </StoreLink>
  );
}

/**
 * The logo picture. With a separate picture for phones, each is drawn only on its own screens (the other is left out of the page
 * layout, not just made small), so a phone never downloads the wide one for show.
 */
export function LogoPicture({ src, mobileSrc, alt, width, height, className, style }: { src: string; mobileSrc?: string | null; alt: string; width: number; height: number; className?: string; style?: CSSProperties }) {
  if (!mobileSrc) return <Image src={src} alt={alt} width={width} height={height} className={className} style={style} />;
  return (
    <>
      <Image src={src} alt={alt} width={width} height={height} className={cn(className, "max-md:hidden")} style={style} />
      <Image src={mobileSrc} alt={alt} width={width} height={height} className={cn(className, "md:hidden")} style={style} />
    </>
  );
}
