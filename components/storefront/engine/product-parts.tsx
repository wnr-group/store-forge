import type { ReactElement } from "react";
import { PartsStyle } from "./header-parts";

/**
 * The parts of a product page that are not blocks, which a merchant can take away without touching the product, its stock or the
 * cart: the stock line, the quantity picker and the "Buy now" shortcut. Each theme's product page marks the ones it draws with
 * `data-sf-part`; a theme that does not draw one simply has nothing to hide. Add to bag stays: it is how a shopper buys.
 */
export const PRODUCT_PARTS = [
  { key: "stock", setting: "showStock", label: "Stock line", help: "In stock or sold out." },
  { key: "quantity", setting: "showQuantity", label: "Quantity picker", help: "Where the theme has one." },
  { key: "buyNow", setting: "showBuyNow", label: "Buy now button", help: "The shortcut next to Add to bag, where the theme has one." },
] as const;

export type ProductPartKey = (typeof PRODUCT_PARTS)[number]["key"];

/** The parts turned off. Only an explicit "off" counts, so every product page saved before this existed shows them all. */
export function hiddenProductParts(settings: Record<string, unknown> | undefined): ProductPartKey[] {
  return PRODUCT_PARTS.filter((p) => settings?.[p.setting] === false).map((p) => p.key);
}

export function ProductPartsStyle({ settings }: { settings: Record<string, unknown> | undefined }): ReactElement | null {
  return <PartsStyle hidden={hiddenProductParts(settings)} />;
}
