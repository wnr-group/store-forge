import { z } from "zod";
import { elementStyleSchema, isEmptyStyle, withStyleValue, type ElementStyle, type StyleDevice, type StyleKey } from "./style";

/**
 * The parts of a header that are not blocks but can still be selected and styled one by one: the logo, the search, the account
 * link, the cart and the wishlist heart. Every theme's header marks them with `data-sf-part`; what the merchant sets for a part is
 * kept on the header section as `settings._parts[part]`, in the same shape as an element's `_style`, so it is saved, published,
 * versioned and restored with the page and reaches the page through the same stylesheet.
 */
export const PARTS_SETTING_KEY = "_parts";

export const HEADER_PARTS = [
  { key: "logo", label: "Logo" },
  { key: "search", label: "Search" },
  { key: "account", label: "Account" },
  { key: "cart", label: "Cart" },
  { key: "wishlist", label: "Wishlist" },
] as const;

export type HeaderPartKey = (typeof HEADER_PARTS)[number]["key"];

export const isHeaderPart = (v: unknown): v is HeaderPartKey => HEADER_PARTS.some((p) => p.key === v);
export const partLabel = (key: string): string => HEADER_PARTS.find((p) => p.key === key)?.label ?? key;

export const partsSchema = z
  .object({ logo: elementStyleSchema.optional(), search: elementStyleSchema.optional(), account: elementStyleSchema.optional(), cart: elementStyleSchema.optional(), wishlist: elementStyleSchema.optional() })
  .strict();

type Parts = Partial<Record<HeaderPartKey, ElementStyle>>;

const partsOf = (settings: Record<string, unknown> | undefined): Parts => {
  const raw = settings?.[PARTS_SETTING_KEY];
  return raw && typeof raw === "object" ? (raw as Parts) : {};
};

export const readPartStyle = (settings: Record<string, unknown> | undefined, part: HeaderPartKey): ElementStyle => partsOf(settings)[part] ?? {};

/** The new `_parts` value with one style property of one part set (or removed when `value` is undefined); undefined when nothing is left. */
export function withPartStyle(settings: Record<string, unknown> | undefined, part: HeaderPartKey, device: StyleDevice, key: StyleKey, value: unknown): Parts | undefined {
  const next: Parts = { ...partsOf(settings) };
  const style = withStyleValue(readPartStyle(settings, part), device, key, value);
  if (isEmptyStyle(style)) delete next[part];
  else next[part] = style;
  return Object.keys(next).length ? next : undefined;
}

/** The new `_parts` value without one part's style. */
export function withoutPartStyle(settings: Record<string, unknown> | undefined, part: HeaderPartKey): Parts | undefined {
  const next: Parts = { ...partsOf(settings) };
  delete next[part];
  return Object.keys(next).length ? next : undefined;
}

/**
 * Where the parts of a header sit relative to each other, after the merchant moved them: `settings._partOrder[part]` is the CSS
 * `order` of that part inside the row it is in (a small whole number; lower comes first). A part that was never moved has none and
 * keeps the theme's own place, so a header saved before this existed is drawn exactly as before.
 */
export const PART_ORDER_SETTING_KEY = "_partOrder";
export const PART_ORDER_LIMIT = 1000;

export const partOrderSchema = z
  .object({
    logo: z.number().int().min(-PART_ORDER_LIMIT).max(PART_ORDER_LIMIT).optional(),
    search: z.number().int().min(-PART_ORDER_LIMIT).max(PART_ORDER_LIMIT).optional(),
    account: z.number().int().min(-PART_ORDER_LIMIT).max(PART_ORDER_LIMIT).optional(),
    cart: z.number().int().min(-PART_ORDER_LIMIT).max(PART_ORDER_LIMIT).optional(),
    wishlist: z.number().int().min(-PART_ORDER_LIMIT).max(PART_ORDER_LIMIT).optional(),
  })
  .strict();

export type PartOrder = Partial<Record<HeaderPartKey, number>>;

export const readPartOrder = (settings: Record<string, unknown> | undefined): PartOrder => {
  const raw = settings?.[PART_ORDER_SETTING_KEY];
  return raw && typeof raw === "object" ? (raw as PartOrder) : {};
};

/** The new `_partOrder` value with some parts given a place (undefined when nothing is left). */
export function withPartOrder(settings: Record<string, unknown> | undefined, orders: PartOrder): PartOrder | undefined {
  const next: PartOrder = { ...readPartOrder(settings), ...orders };
  return Object.keys(next).length ? next : undefined;
}

/**
 * The rule that gives each moved part its place. A part is a flex or grid item of its row (or, when the theme wraps it, the wrapper
 * has no box of its own and its children are the items), so the order is set on both (the children only of a wrapper that has no box of its own). Only whole numbers for the five known parts
 * ever reach it.
 */
export function partOrderCss(settings: Record<string, unknown> | undefined): string {
  const parsed = partOrderSchema.safeParse(readPartOrder(settings));
  if (!parsed.success) return "";
  return HEADER_PARTS.filter((p) => typeof parsed.data[p.key] === "number")
    .map((p) => `[data-sf-part=${p.key}],[data-sf-part=${p.key}].contents>*{order:${parsed.data[p.key]}}`)
    .join("");
}

/** What the style controls offer for a part: it is an icon or a field, so colours, background, spacing, size, border, opacity and effects. */
export const PART_CAPABILITIES = ["textColor", "background", "spacing", "size", "border", "opacity", "effects", "visibility"] as const;
