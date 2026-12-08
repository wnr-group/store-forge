import type { ReactElement } from "react";

/**
 * The parts of a header a merchant can take away without removing the header: the search, the bag, the account link and the
 * wishlist heart. Every theme's header marks these with `data-sf-part`, and this one style (written only when something is turned
 * off) hides them wherever they are, in the bar or in the phone menu, so all four looks behave the same.
 */
export const HEADER_PARTS = [
  { key: "search", setting: "showSearch", label: "Search", help: "The search field or button." },
  { key: "cart", setting: "showCart", label: "Cart", help: "The shopping bag." },
  { key: "account", setting: "showAccount", label: "Account", help: "The link to the shopper's account." },
  { key: "wishlist", setting: "showWishlist", label: "Wishlist", help: "The heart that opens the wishlist." },
] as const;

export type HeaderPartKey = (typeof HEADER_PARTS)[number]["key"];

/** The parts turned off. Only an explicit "off" counts, so every header saved before this existed shows all of them. */
export function hiddenHeaderParts(settings: Record<string, unknown> | undefined): HeaderPartKey[] {
  return HEADER_PARTS.filter((p) => settings?.[p.setting] === false).map((p) => p.key);
}

/** One style that hides the marked parts that are turned off, written only when something is (the header's and the product page's use it). */
export function PartsStyle({ hidden }: { hidden: readonly string[] }): ReactElement | null {
  if (hidden.length === 0) return null;
  return <style>{hidden.map((k) => `[data-sf-part="${k}"]{display:none!important}`).join("")}</style>;
}

export function HeaderPartsStyle({ settings }: { settings: Record<string, unknown> | undefined }): ReactElement | null {
  return <PartsStyle hidden={hiddenHeaderParts(settings)} />;
}
