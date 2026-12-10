import { defaultPageDocument, resolvePageDocument, routeForHref, storedPageDocument, withPageContent, type StoreRoute } from "@/lib/storefront/pages";
import type { TemplateDocument } from "@/lib/templates/document";
import type { PreviewStoreData } from "./types";

/** The designed pages a theme ships. Every other page a link can lead to is built from the theme's settings or generated. */
export type PreviewDocs = { index?: TemplateDocument | null; product?: TemplateDocument | null; collection?: TemplateDocument | null };

export type PreviewView = { document: TemplateDocument; resource?: Record<string, unknown>; label: string };

/** A link that cannot be followed inside a preview, with the words to tell the person why. */
export type PreviewMiss = { message: string };

type Theme = Record<string, unknown> | null | undefined;

const LABELS: Record<string, string> = { products: "All products", collections: "Collections", search: "Search", cart: "Cart", wishlist: "Wishlist", about: "About", contact: "Contact" };

/** What a link in a preview leads to. Null for another site, an anchor, a mail or phone link. */
export function routeOf(href: string): StoreRoute | null {
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return null;
  return routeForHref(href);
}

/** The product as a product page shows it: the full page data when it is the one at hand, else the listing summary. */
function productResource(data: PreviewStoreData, slug: string): Record<string, unknown> | undefined {
  if (data.productPage && data.productPage.slug === slug) return data.productPage;
  const p = data.store.products.find((x) => x.slug === slug) ?? data.store.products[0];
  return p ? { ...p, images: p.image_path ? [p.image_path] : [], options: [], variants: [] } : undefined;
}

/** A collection with its products, as a collection page shows it. */
function collectionResource(data: PreviewStoreData, slug: string): Record<string, unknown> | undefined {
  const c = data.collections.find((x) => x.slug === slug) ?? data.collections[0];
  return c ? { ...c, products: data.collectionProducts?.[c.slug] ?? data.store.products } : undefined;
}

/**
 * The page a route shows, drawn from the theme the way the live store would: the theme's own home, product and collection
 * pages, a page the theme saved a design for (cart, about, contact ...), else the generated one. The store's content pages
 * (About, Contact ...) use the theme's shared content layout.
 */
export function viewForRoute(route: StoreRoute, docs: PreviewDocs, theme: Theme, data: PreviewStoreData, shape: (doc: TemplateDocument, kind: "index" | "product" | "collection") => TemplateDocument = (d) => d): PreviewView | PreviewMiss {
  switch (route.page) {
    case "home":
      return docs.index ? { document: shape(docs.index, "index"), label: "Home" } : { message: "This theme has no home page." };
    case "product":
      return docs.product ? { document: shape(docs.product, "product"), resource: productResource(data, route.slug), label: "Product" } : { message: "This theme has no product page." };
    case "collection":
      return docs.collection ? { document: shape(docs.collection, "collection"), resource: collectionResource(data, route.slug), label: "Collection" } : { message: "This theme has no collection page." };
    case "content": {
      const page = data.contentPages?.find((p) => p.slug === route.slug);
      if (!page) return { message: `There is no page at /${route.slug} yet.` };
      return { document: withPageContent(resolvePageDocument(theme, "content", defaultPageDocument("content")), page), label: page.title };
    }
    case "about":
    case "contact": {
      // A page the store wrote under Pages wins, as it does on the live store; then the theme's own design; then a placeholder.
      const written = data.contentPages?.find((p) => p.slug === route.page);
      if (written) return { document: withPageContent(resolvePageDocument(theme, "content", defaultPageDocument("content")), written), label: written.title };
      return { document: storedPageDocument(theme, route.page) ?? defaultPageDocument(route.page), label: LABELS[route.page] };
    }
    case "search":
      return { document: resolvePageDocument(theme, "search", defaultPageDocument("search")), resource: { products: data.store.products }, label: LABELS.search };
    default:
      return { document: resolvePageDocument(theme, route.page, defaultPageDocument(route.page)), label: LABELS[route.page] };
  }
}

export const isMiss = (v: PreviewView | PreviewMiss): v is PreviewMiss => "message" in v;

/** Why a link that has no route cannot be followed in a preview. */
export function missMessage(href: string): string {
  return /^https?:/i.test(href) ? "That link leaves the store." : "Sign-in, account and checkout pages are not part of a theme preview.";
}
