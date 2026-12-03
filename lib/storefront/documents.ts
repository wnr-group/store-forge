import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { DOCUMENT_SCHEMA_VERSION } from "@/lib/templates/document";

/**
 * Small documents for storefront pages that are not designed in the editor (content pages, search results, the
 * collections index). They are built from the engine's own sections, so they get the store's header, footer and theme
 * like every other page and never need their own markup.
 */

const node = (type: string, settings: Record<string, unknown>, blocks: [string, ComponentNode][] = []): ComponentNode => ({
  type,
  settings,
  blocks: Object.fromEntries(blocks),
  block_order: blocks.map(([id]) => id),
});

const doc = (sections: [string, ComponentNode][]): TemplateDocument => ({
  schemaVersion: DOCUMENT_SCHEMA_VERSION,
  layout: "classic",
  sections: Object.fromEntries(sections),
  order: sections.map(([id]) => id),
});

/**
 * A content page. The body is plain text: a blank line starts a paragraph and a paragraph starting with "# " is a
 * heading. Everything else goes through the engine's rich text renderer, which strips HTML.
 */
export function pageDocument(title: string, body: string): TemplateDocument {
  const blocks: [string, ComponentNode][] = [["title", node("heading", { text: title, level: "h1", alignment: "left" })]];
  body
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 200)
    .forEach((part, i) => {
      blocks.push(
        part.startsWith("# ")
          ? [`b${i}`, node("heading", { text: part.slice(2).trim(), level: "h2", alignment: "left" })]
          : [`b${i}`, node("text", { content: part, alignment: "left" })],
      );
    });
  return doc([["content", node("rich-text", { alignment: "left", maxWidth: "normal", backgroundColor: "transparent" }, blocks)]]);
}

/** The collections index: the collection list section over every active collection. */
export function collectionsDocument(): TemplateDocument {
  return doc([["collections", node("collection-list", { title: "Collections", columns: 3, showProductCount: true })]]);
}

/**
 * The category index: the category browser over the store's top-level categories. Everything it shows (names, pictures,
 * descriptions, the hierarchy) comes from the page's resource, never from this document.
 */
export function categoriesDocument(): TemplateDocument {
  return doc([["categories", node("category-browser", {})]]);
}

/**
 * One category: the category browser (trail, name, description, subcategories) and the store's own product grid, so every look
 * lists the category's products with its own cards and filters. A category can hold both subcategories and products of its own.
 * `showProducts` false leaves the grid out: for a category with subcategories and no products of its own, whose page is then a
 * way through to them rather than an empty listing. A category with neither keeps the grid, which shows its empty state.
 */
export function categoryDocument(showProducts = true): TemplateDocument {
  const sections: [string, ComponentNode][] = [["category", node("category-browser", {})]];
  if (showProducts) sections.push(["grid", node("product-grid", {})]);
  return doc(sections);
}

/** A product grid under a heading: used for the all-products page and for search results. */
export function productListDocument(title: string, note?: string): TemplateDocument {
  const intro: [string, ComponentNode][] = [["title", node("heading", { text: title, level: "h1", alignment: "left" })]];
  if (note) intro.push(["note", node("text", { content: note, alignment: "left" })]);
  return doc([
    ["intro", node("rich-text", { alignment: "left", maxWidth: "wide", backgroundColor: "transparent" }, intro)],
    ["grid", node("product-grid", {})],
  ]);
}

/** Case-insensitive search over name and short description; blank terms match nothing. */
export function searchProducts<T extends { name: string; short_description?: string | null }>(products: T[], term: string): T[] {
  const words = term.trim().toLowerCase().slice(0, 100).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  // Every word has to appear in the name or description, in any order, so "blue shirt" finds "Shirt, blue".
  return products.filter((p) => {
    const text = `${p.name} ${p.short_description ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The bag page: one cart section. The lines live in the shopper's browser, so the page itself holds no store data. */
export function cartDocument(): TemplateDocument {
  return doc([["cart", node("cart", {})]]);
}

/** The wishlist page: one wishlist section. The saved products live in the shopper's browser. */
export function wishlistDocument(): TemplateDocument {
  return doc([["wishlist", node("wishlist", {})]]);
}

/** Checkout: one checkout section. The bag lives in the browser; every price shown comes from the API. */
export function checkoutDocument(): TemplateDocument {
  return doc([["checkout", node("checkout", {})]]);
}

/** One order, opened with the token this browser saved when the order was placed. */
export function orderDocument(): TemplateDocument {
  return doc([["order", node("order", {})]]);
}

/** The shopper's account area (sign in, sign up, overview, orders, one order, addresses): one account section told which view to show. */
export function accountDocument(): TemplateDocument {
  return doc([["account", node("account", {})]]);
}

/** The orders this browser placed in this store. */
export function ordersDocument(): TemplateDocument {
  return doc([["orders", node("orders", {})]]);
}
