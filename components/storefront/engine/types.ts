import type { CategoryCrumb, StorefrontCategory } from "@/lib/storefront/category-tree";
import type { TemplateDocument } from "@/lib/templates/document";
import type { ProductPresentation } from "@/lib/templates/product-presentation";
import type { StorefrontData } from "@/lib/templates/types";
import type { ProductOption, ProductVariantSummary } from "@/lib/templates/variant-selection";

export type RenderMode = "public" | "preview" | "editor";

export interface CollectionSummary {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image_path?: string | null;
  product_count?: number;
}

export interface CollectionProductSummary {
  name: string;
  slug: string;
  short_description?: string | null;
  price_minor: number;
  compare_at_price_minor?: number | null;
  image_path?: string | null;
  available?: boolean;
}

export interface ProductDetailData {
  id?: string;
  name: string;
  slug: string;
  short_description?: string | null;
  description_html?: string | null;
  price_minor: number;
  compare_at_price_minor?: number | null;
  /** False when the product cannot be bought now. */
  available?: boolean;
  sku?: string | null;
  type?: string | null;
  category?: string | null;
  category_id?: string | null;
  /** Slug of the main category, as the API sent it (it may be hidden: only `category_path` is safe to link). */
  category_slug?: string | null;
  /**
   * Top level first, ending with the main category. Only set when the store has category navigation on AND the category is
   * visible in its category tree; otherwise absent, and the product page shows its category exactly as before.
   */
  category_path?: CategoryCrumb[];
  collection_id?: string | null;
  image_path?: string | null;
  images?: string[];
  options?: ProductOption[];
  variants?: ProductVariantSummary[];
  /** The product's own presentation (the published one on the storefront, the draft in the editor), or null. */
  presentation?: ProductPresentation | null;
  [key: string]: unknown;
}

export interface CollectionDetailData {
  id?: string;
  name: string;
  slug: string;
  description?: string | null;
  image_path?: string | null;
  products?: {
    name: string;
    slug: string;
    short_description?: string | null;
    price_minor: number;
    compare_at_price_minor?: number | null;
    image_path?: string | null;
    [key: string]: unknown;
  }[];
  [key: string]: unknown;
}

/**
 * A category page: the category, the products assigned to it directly, its visible subcategories and the trail to it. `kind`
 * tells the shared product grids this is not a collection (so no collection is marked as the one being shown).
 */
export interface CategoryDetailData {
  kind: "category";
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image_path?: string | null;
  products: CollectionProductSummary[];
  /** Subcategories, in the store's order; empty for a category with none (or one the tree could not place). */
  children: StorefrontCategory[];
  /** Top level first, ending with this category. */
  breadcrumb: CategoryCrumb[];
  [key: string]: unknown;
}

/** The category index: every top-level category. */
export interface CategoryIndexData {
  kind: "category-index";
  children: StorefrontCategory[];
  [key: string]: unknown;
}

/** True when the page shows a category (or the category index), whose slug must never be read as a collection's. */
export const isCategoryResource = (resource: unknown): boolean => {
  const kind = (resource as { kind?: unknown } | null | undefined)?.kind;
  return kind === "category" || kind === "category-index";
};

export interface RenderContext {
  store: StorefrontData | {
    name: string;
    slug: string;
    description?: string | null;
    logo_path?: string | null;
    currency?: string;
    products?: {
      name: string;
      slug: string;
      short_description?: string | null;
      price_minor: number;
      compare_at_price_minor?: number | null;
      image_path?: string | null;
      [key: string]: unknown;
    }[];
    [key: string]: unknown;
  };
  resource?: ProductDetailData | CollectionDetailData | Record<string, unknown>;
  collections?: CollectionSummary[];
  /** Active products of the collections that featured sections point at, by collection slug. Real tenant data only. */
  collectionProducts?: Record<string, CollectionProductSummary[]>;
  theme?: Record<string, unknown>;
  mode?: RenderMode;
  selectedOptions?: Record<string, string>;
  onSelectOption?: (option: string, value: string) => void;
  [key: string]: unknown;
}

export interface TemplateRendererProps {
  document: TemplateDocument;
  context: RenderContext;
  mode?: RenderMode;
}
