import "server-only";
import { cache } from "react";
import { z } from "zod";
import {
  getPublicCategoriesApi,
  getPublicCategoryApi,
  getPublicCollectionApi,
  getPublicCollectionsApi,
  getPublicLayoutApi,
  getPublicLayoutForApi,
  getPublicProductApi,
  getStorefrontApi,
  type PublicCollectionApi,
  type PublicProductApi,
  type PublicLayoutApi,
} from "@/lib/api/endpoints/public-api";
import { AppError } from "@/lib/errors";
import type { CategoryDetailData, CategoryIndexData, CollectionProductSummary } from "@/components/storefront/engine/types";
import { findCategoryPath, normalizeCategoryTree, toCrumbs, type StorefrontCategory } from "@/lib/storefront/category-tree";
import { featuredCollectionSlugs } from "@/lib/storefront/featured";
import { faviconUrlFromTheme } from "@/lib/storefront/seo";
import { categoryNavigationEnabled } from "@/lib/templates/engine/theme-style";
import type { TemplateDocument } from "@/lib/templates/document";
import { parsePresentation } from "@/lib/templates/product-presentation";

const templateSchema = z.object({
  key: z.string(),
  accent_color: z.string().nullable(),
  hero_heading: z.string().nullable(),
  hero_subheading: z.string().nullable(),
  hero_image_path: z.string().nullable(),
});

/** `template` is optional and nullable so a store with no settings, or a database not yet migrated, still renders the default. */
export const storefrontSchema = z.object({
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  logo_path: z.string().nullable(),
  /** Home page SEO text. Optional so an API that predates it still parses. */
  meta_title: z.string().nullish(),
  meta_description: z.string().nullish(),
  currency: z.string(),
  products: z.array(
    z.object({
      name: z.string(),
      slug: z.string(),
      short_description: z.string().nullable(),
      price_minor: z.number(),
      compare_at_price_minor: z.number().nullable(),
      image_path: z.string().nullable(),
    }),
  ),
  template: templateSchema.nullish(),
});

export type PublicStorefront = z.infer<typeof storefrontSchema>;

/**
 * Public data for <slug>.<root domain>, from `GET /public/storefronts/:slug` of the StoreForge API. No session is involved
 * and none is trusted: the slug comes from the Host header, and the API returns only public fields of an active store in
 * an active company. Unknown, inactive and suspended stores all answer 404, which is "no store". Memoized per request:
 * generateMetadata and the page both ask for the same store, which should cost one API call, not two.
 */
export const getPublicStorefront = cache(async (slug: string): Promise<PublicStorefront | null> => {
  try {
    const s = await getStorefrontApi(slug);
    return storefrontSchema.parse({
      name: s.name,
      slug: s.slug,
      description: s.description,
      logo_path: s.logoPath,
      meta_title: s.metaTitle ?? null,
      meta_description: s.metaDescription ?? null,
      currency: s.currency,
      products: s.products.map((p) => ({
        name: p.name,
        slug: p.slug,
        short_description: p.shortDescription,
        price_minor: p.priceMinor,
        compare_at_price_minor: p.compareAtPriceMinor,
        image_path: p.imagePath,
      })),
      template: s.template,
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
});

/**
 * The store's PUBLISHED theme settings document, or null. Read from the layout endpoint on its own, not through
 * getPublishedDesign, because that returns null for a store without a published page even when a theme is published.
 * Memoized per request, so a layout and its page share one read. A failure is null: the metadata that depends on it then
 * keeps its defaults (platform icon, indexable, no sharing picture) and never breaks a page.
 */
export const getPublishedTheme = cache(async (slug: string): Promise<Record<string, unknown> | null> => {
  try {
    return (await getPublicLayoutApi(slug, "index")).theme ?? null;
  } catch {
    return null;
  }
});

/** The tab icon URL of a store: the favicon of its published theme (Studio > Brand), or null. */
export const getStorefrontFavicon = cache(async (slug: string): Promise<string | null> => faviconUrlFromTheme(await getPublishedTheme(slug)));

/** What the engine renders for a store: its published page, theme and groups, plus its collections. */
export type PublishedDesign = {
  layout: PublicLayoutApi & { template: NonNullable<PublicLayoutApi["template"]> };
  collections: PublicCollectionApi[];
  /** Products of the collections the page features, by collection slug: this store's own active products only. */
  collectionProducts: Record<string, CollectionProductSummary[]>;
};

/**
 * The active products of every collection a page features, fetched once per distinct collection and in parallel (never one
 * call per section or per product). The API resolves each collection inside the store named by `slug`, so another store's
 * products cannot come back. A collection that cannot be read is simply absent: its section shows an empty state.
 */
export async function loadCollectionProducts(slug: string, docs: (TemplateDocument | null | undefined)[], collections: PublicCollectionApi[]): Promise<Record<string, CollectionProductSummary[]>> {
  const wanted = featuredCollectionSlugs(docs, collections);
  const loaded = await Promise.all(wanted.map(async (collectionSlug) => ({ collectionSlug, products: await getPublicCollectionApi(slug, collectionSlug).then((c) => c.products as CollectionProductSummary[], () => null) })));
  const result: Record<string, CollectionProductSummary[]> = {};
  for (const { collectionSlug, products } of loaded) if (products) result[collectionSlug] = products;
  return result;
}

/**
 * The store's PUBLISHED design, or null when it has not published one (the storefront then shows its built-in
 * template). Only published work comes back from the API, so a draft can never reach a shopper. A failure here must not
 * take the store down: it is treated as "no published design" and the built-in template renders.
 */
export const getPublishedDesign = cache(async (slug: string): Promise<PublishedDesign | null> => {
  try {
    const layout = await getPublicLayoutApi(slug, "index");
    if (!layout.template?.document) return null;
    const collections = await getPublicCollectionsApi(slug).catch(() => []);
    const collectionProducts = await loadCollectionProducts(slug, [layout.template.document as unknown as TemplateDocument], collections);
    return { layout: layout as PublishedDesign["layout"], collections, collectionProducts };
  } catch {
    return null;
  }
});

type PageKind = "product" | "collection";

/** The pieces the engine needs to render one resource page. */
export type PublishedResourcePage = {
  layout: PublicLayoutApi & { template: NonNullable<PublicLayoutApi["template"]> };
  collections: PublicCollectionApi[];
  collectionProducts: Record<string, CollectionProductSummary[]>;
  resource: Record<string, unknown>;
  store: PublicStorefront;
};

const notFoundToNull = async <T,>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
};

/** The published design for a product or collection page. Null when the store has not published one: the page then does not exist. */
const getResourceLayout = cache(async (slug: string, kind: PageKind, resource: string) => {
  try {
    const layout = await getPublicLayoutForApi(slug, kind, resource);
    return layout.template?.document ? (layout as PublishedResourcePage["layout"]) : null;
  } catch {
    return null;
  }
});

/** A public product as the engine's product blocks read it (pictures, options, variants, related products). */
export function toProductResource(data: PublicProductApi): Record<string, unknown> {
  const imagePathById = new Map(data.images.map((i) => [i.id, i.path]));
  return {
    name: data.product.name,
    slug: data.product.slug,
    // The product description block shows this field; the full description beats the short one.
    short_description: data.product.description ?? data.product.short_description,
    price_minor: data.product.price_minor,
    compare_at_price_minor: data.product.compare_at_price_minor,
    available: data.product.available ?? true,
    sku: data.product.sku,
    type: data.product.product_type,
    category: data.product.category_name,
    category_slug: data.product.category_slug ?? null,
    image_path: data.images[0]?.path ?? null,
    images: data.images.map((i) => i.path),
    options: data.options.map((o) => ({ id: o.name, name: o.name, values: o.values })),
    variants: data.variants.map((v) => ({
      id: v.id,
      title: v.title,
      price_minor: v.price_minor,
      compare_at_price_minor: v.compare_at_price_minor,
      sku: v.sku,
      image_path: v.image_id ? (imagePathById.get(v.image_id) ?? null) : null,
      option_values: v.options ?? {},
    })),
    related: data.related,
    // Published settings of this product only. Parsed defensively: anything unusable is null and the page renders as the
    // store design says, so a bad or newer document can never break a product page.
    presentation: parsePresentation(data.presentation),
  };
}

/** One product page: the product from the API mapped to what the engine's product blocks read, plus the published design. */
export const getPublishedProductPage = cache(async (slug: string, productSlug: string): Promise<PublishedResourcePage | null> => {
  const [data, layout, collections, store] = await Promise.all([
    notFoundToNull(() => getPublicProductApi(slug, productSlug)),
    getResourceLayout(slug, "product", productSlug),
    getPublicCollectionsApi(slug).catch(() => []),
    getPublicStorefront(slug),
  ]);
  if (!data || !layout || !store) return null;
  const [collectionProducts, categoryPath] = await Promise.all([
    loadCollectionProducts(slug, [layout.template.document as unknown as TemplateDocument], collections),
    productCategoryPath(slug, layout.theme, data.product.category_slug),
  ]);
  const resource = toProductResource(data);
  if (categoryPath) resource.category_path = toCrumbs(categoryPath);
  return {
    layout,
    collections,
    collectionProducts,
    store,
    resource,
  };
});

/**
 * The trail to a product's main category, only when the store has category navigation on and that category is visible in
 * its category tree. Otherwise null, and the product page stays exactly as it was (the tree is not even requested).
 */
async function productCategoryPath(slug: string, theme: unknown, categorySlug: string | null | undefined): Promise<StorefrontCategory[] | null> {
  if (!categorySlug || !categoryNavigationEnabled(theme)) return null;
  return findCategoryPath(await getPublicCategoryTree(slug), categorySlug);
}

/** One collection page: the collection with its active products, plus the published design. */
export const getPublishedCollectionPage = cache(async (slug: string, collectionSlug: string): Promise<PublishedResourcePage | null> => {
  const [data, layout, collections, store] = await Promise.all([
    notFoundToNull(() => getPublicCollectionApi(slug, collectionSlug)),
    getResourceLayout(slug, "collection", collectionSlug),
    getPublicCollectionsApi(slug).catch(() => []),
    getPublicStorefront(slug),
  ]);
  if (!data || !layout || !store) return null;
  const collectionProducts = await loadCollectionProducts(slug, [layout.template.document as unknown as TemplateDocument], collections);
  return { layout, collections, collectionProducts, store, resource: { ...data.collection, products: data.products } };
});

// --- Category navigation -----------------------------------------------------------------------------------------------------

/**
 * The store's visible category tree, nested, at any depth. Cached per store (the API call carries the store's own cache tag) and
 * memoized per request, so a page and its metadata share one call. A failure is an empty tree: category navigation then shows
 * its empty state and product pages simply leave their category trail out; it never takes a page down.
 */
export const getPublicCategoryTree = cache(async (slug: string): Promise<StorefrontCategory[]> => {
  try {
    return normalizeCategoryTree(await getPublicCategoriesApi(slug));
  } catch {
    return [];
  }
});

/** What every category page needs once the store has category navigation on: the store and its published frame. */
export type CategoryNavigation = { store: PublicStorefront; frame: PublishedFrame };

/**
 * The store and its published frame when it has category navigation switched on in its PUBLISHED theme; null otherwise (an
 * unknown store, a store without a published design, or one that has not switched it on). Nothing about categories is fetched
 * for a store that has it off.
 */
export const getCategoryNavigation = cache(async (slug: string): Promise<CategoryNavigation | null> => {
  const [store, frame] = await Promise.all([getPublicStorefront(slug), getPublishedFrame(slug)]);
  if (!store || !frame || !categoryNavigationEnabled(frame.layout.theme)) return null;
  return { store, frame };
});

/** The category index: the top-level categories (each knows its own subcategories). */
export const getCategoryIndexPage = cache(async (slug: string): Promise<(CategoryNavigation & { resource: CategoryIndexData }) | null> => {
  const nav = await getCategoryNavigation(slug);
  if (!nav) return null;
  return { ...nav, resource: { kind: "category-index", children: await getPublicCategoryTree(slug) } };
});

/**
 * One category page: the category with the products assigned to it directly, its subcategories and the trail to it, all from the
 * API. Null when category navigation is off or the category is unknown or hidden. A category the API shows but the tree could
 * not place (cut off by its row limit) still shows its products, with a trail of just itself.
 */
export const getCategoryPage = cache(async (slug: string, categorySlug: string): Promise<(CategoryNavigation & { resource: CategoryDetailData }) | null> => {
  const nav = await getCategoryNavigation(slug);
  if (!nav) return null;
  const [data, tree] = await Promise.all([notFoundToNull(() => getPublicCategoryApi(slug, categorySlug)), getPublicCategoryTree(slug)]);
  if (!data?.category) return null;
  const { category } = data;
  const path = findCategoryPath(tree, category.slug);
  return {
    ...nav,
    resource: {
      kind: "category",
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      image_path: category.image_path,
      products: (data.products ?? []) as CollectionProductSummary[],
      children: path ? path[path.length - 1].children : [],
      breadcrumb: path ? toCrumbs(path) : [{ name: category.name, slug: category.slug }],
    },
  };
});

/** Shared frame for pages the engine builds from a small generated document: the store's published header, footer and theme. */
export type PublishedFrame = { layout: PublishedDesign["layout"]; collections: PublicCollectionApi[]; collectionProducts?: Record<string, CollectionProductSummary[]> };

export const getPublishedFrame = async (slug: string): Promise<PublishedFrame | null> => getPublishedDesign(slug);
