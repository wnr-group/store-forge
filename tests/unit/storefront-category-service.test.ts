import { beforeEach, describe, expect, it, vi } from "vitest";
/** An API error from the SAME module instance the freshly loaded service checks against (modules are reset between tests). */
const apiError = async (code: "NOT_FOUND" | "UNKNOWN", message: string) => new (await import("@/lib/errors")).AppError(code, message);

/**
 * Category navigation in the storefront service: a store sees categories only when its PUBLISHED theme switched them on, every
 * call is made for the store being shown and nobody else, and a hidden or unknown category is simply not there.
 */

const api = {
  storefront: vi.fn(),
  layout: vi.fn(),
  layoutFor: vi.fn(),
  collections: vi.fn(),
  collection: vi.fn(),
  product: vi.fn(),
  categories: vi.fn(),
  category: vi.fn(),
};
vi.mock("@/lib/api/endpoints/public-api", () => ({
  getStorefrontApi: (...a: unknown[]) => api.storefront(...a),
  getPublicLayoutApi: (...a: unknown[]) => api.layout(...a),
  getPublicLayoutForApi: (...a: unknown[]) => api.layoutFor(...a),
  getPublicCollectionsApi: (...a: unknown[]) => api.collections(...a),
  getPublicCollectionApi: (...a: unknown[]) => api.collection(...a),
  getPublicProductApi: (...a: unknown[]) => api.product(...a),
  getPublicCategoriesApi: (...a: unknown[]) => api.categories(...a),
  getPublicCategoryApi: (...a: unknown[]) => api.category(...a),
}));

const store = (slug: string) => ({ name: `Store ${slug}`, slug, description: null, logoPath: null, currency: "INR", products: [], template: null });
const theme = (on?: boolean) => ({ settings: on === undefined ? {} : { layout: { categoryNavigation: on } } });
const layout = (on?: boolean) => ({ source: "assigned", template: { name: "t", version_number: 1, document: { schemaVersion: 1, layout: "classic", sections: {}, order: [] } }, theme: theme(on), groups: {} });
const node = (slug: string, children: unknown[] = []) => ({ id: `id-${slug}`, parent_id: null, name: slug.toUpperCase(), slug, description: null, image_path: null, display_order: 0, product_count: 0, depth: 1, children });
const card = (slug: string) => ({ name: slug, slug, short_description: null, price_minor: 100, compare_at_price_minor: null, image_path: null, available: true });
const TREE = [node("top", [node("middle", [node("leaf")]), node("side")])];

const publicProduct = (categorySlug: string | null | undefined) => ({
  store: { name: "S", slug: "s", description: null, logo_path: null, currency: "INR" },
  product: { name: "P", slug: "p", description: null, short_description: null, product_type: null, sku: null, price_minor: 1, compare_at_price_minor: null, has_variants: false, category_name: "LEAF", ...(categorySlug === undefined ? {} : { category_slug: categorySlug }) },
  images: [],
  options: [],
  variants: [],
  related: [],
});

/** The store `slug` with category navigation set as given in its published theme. */
function storeWith(on?: boolean) {
  api.storefront.mockImplementation(async (slug: string) => store(slug));
  api.layout.mockResolvedValue(layout(on));
  api.layoutFor.mockResolvedValue(layout(on));
  api.collections.mockResolvedValue([]);
  api.categories.mockResolvedValue(TREE);
}

async function service() {
  return import("@/services/storefront.service");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  for (const fn of Object.values(api)) fn.mockReset();
});

describe("category navigation is opt-in", () => {
  it("is off for a store whose theme does not switch it on, and then no category data is requested", async () => {
    for (const on of [undefined, false]) {
      storeWith(on);
      const s = await service();
      expect(await s.getCategoryNavigation("acme")).toBeNull();
      expect(await s.getCategoryIndexPage("acme")).toBeNull();
      expect(await s.getCategoryPage("acme", "leaf")).toBeNull();
    }
    expect(api.categories).not.toHaveBeenCalled();
    expect(api.category).not.toHaveBeenCalled();
  });

  it("is off for a store with no published design and for an unknown store", async () => {
    storeWith(true);
    api.layout.mockResolvedValue({ source: null, template: null, theme: null, groups: {} });
    expect(await (await service()).getCategoryIndexPage("acme")).toBeNull();
    vi.resetModules();
    storeWith(true);
    api.storefront.mockRejectedValue(await apiError("NOT_FOUND", "Store not found."));
    expect(await (await service()).getCategoryIndexPage("nope")).toBeNull();
  });

  it("is on for a store whose published theme says exactly true", async () => {
    storeWith(true);
    const page = await (await service()).getCategoryIndexPage("acme");
    expect(page?.store.slug).toBe("acme");
    expect(page?.resource).toMatchObject({ kind: "category-index" });
    expect(page?.resource.children.map((c) => c.slug)).toEqual(["top"]);
    expect(api.categories).toHaveBeenCalledWith("acme");
  });
});

describe("a category page", () => {
  it("has the category, its direct products, its subcategories and the trail from the top level", async () => {
    storeWith(true);
    api.category.mockResolvedValue({ store: {}, category: { id: "id-middle", name: "MIDDLE", slug: "middle", description: "About it", image_path: null }, products: [card("one"), card("two")] });
    const page = await (await service()).getCategoryPage("acme", "middle");
    expect(api.category).toHaveBeenCalledWith("acme", "middle");
    expect(page?.resource).toMatchObject({ kind: "category", id: "id-middle", name: "MIDDLE", slug: "middle", description: "About it" });
    expect(page?.resource.products.map((p) => p.slug)).toEqual(["one", "two"]);
    expect(page?.resource.children.map((c) => c.slug)).toEqual(["leaf"]);
    expect(page?.resource.breadcrumb).toEqual([{ name: "TOP", slug: "top" }, { name: "MIDDLE", slug: "middle" }]);
  });

  it("a category with both subcategories and products keeps both", async () => {
    storeWith(true);
    api.category.mockResolvedValue({ store: {}, category: { id: "id-top", name: "TOP", slug: "top", description: null, image_path: null }, products: [card("own")] });
    const page = await (await service()).getCategoryPage("acme", "top");
    expect(page?.resource.children.map((c) => c.slug)).toEqual(["middle", "side"]);
    expect(page?.resource.products).toHaveLength(1);
  });

  it("is not found when the API says so (unknown, inactive or under an inactive category)", async () => {
    storeWith(true);
    api.category.mockRejectedValue(await apiError("NOT_FOUND", "Category not found."));
    expect(await (await service()).getCategoryPage("acme", "gone")).toBeNull();
  });

  it("does not hide a real failure of the category request", async () => {
    storeWith(true);
    api.category.mockRejectedValue(await apiError("UNKNOWN", "down"));
    await expect((await service()).getCategoryPage("acme", "leaf")).rejects.toMatchObject({ code: "UNKNOWN" });
  });

  it("still lists the products of a category the tree could not place, with a trail of just itself", async () => {
    storeWith(true);
    api.category.mockResolvedValue({ store: {}, category: { id: "id-far", name: "FAR", slug: "far", description: null, image_path: null }, products: [card("x")] });
    const page = await (await service()).getCategoryPage("acme", "far");
    expect(page?.resource.breadcrumb).toEqual([{ name: "FAR", slug: "far" }]);
    expect(page?.resource.children).toEqual([]);
  });

  it("a failing category tree is an empty tree, never a broken page", async () => {
    storeWith(true);
    api.categories.mockRejectedValue(await apiError("UNKNOWN", "down"));
    const s = await service();
    expect(await s.getPublicCategoryTree("acme")).toEqual([]);
    expect((await s.getCategoryIndexPage("acme"))?.resource.children).toEqual([]);
  });

  it("asks only for the store being shown", async () => {
    storeWith(true);
    api.category.mockResolvedValue({ store: {}, category: { id: "id-leaf", name: "LEAF", slug: "leaf", description: null, image_path: null }, products: [] });
    const s = await service();
    await s.getCategoryPage("store-a", "leaf");
    await s.getCategoryPage("store-b", "leaf");
    expect(api.categories.mock.calls.map((c) => c[0]).sort()).toEqual(["store-a", "store-b"]);
    expect(api.category.mock.calls).toEqual([["store-a", "leaf"], ["store-b", "leaf"]]);
  });
});

describe("the product page's category trail", () => {
  it("is the linked path when navigation is on and the main category is visible", async () => {
    storeWith(true);
    api.product.mockResolvedValue(publicProduct("leaf"));
    const page = await (await service()).getPublishedProductPage("acme", "p");
    expect(page?.resource.category_slug).toBe("leaf");
    expect(page?.resource.category_path).toEqual([{ name: "TOP", slug: "top" }, { name: "MIDDLE", slug: "middle" }, { name: "LEAF", slug: "leaf" }]);
    expect(page?.resource.category).toBe("LEAF");
  });

  it("is left out when the main category is hidden or unknown to the tree", async () => {
    storeWith(true);
    api.product.mockResolvedValue(publicProduct("hidden"));
    const page = await (await service()).getPublishedProductPage("acme", "p");
    expect(page?.resource.category_path).toBeUndefined();
    expect(page?.resource.category).toBe("LEAF");
  });

  it("is just the category itself for a product of a top-level category", async () => {
    storeWith(true);
    api.product.mockResolvedValue(publicProduct("top"));
    expect((await (await service()).getPublishedProductPage("acme", "p"))?.resource.category_path).toEqual([{ name: "TOP", slug: "top" }]);
  });

  it("is left out when the category tree cannot be loaded, and the product page still renders", async () => {
    storeWith(true);
    api.categories.mockRejectedValue(await apiError("UNKNOWN", "down"));
    api.product.mockResolvedValue(publicProduct("leaf"));
    const page = await (await service()).getPublishedProductPage("acme", "p");
    expect(page?.resource.name).toBe("P");
    expect(page?.resource.category_path).toBeUndefined();
    expect(page?.resource.category).toBe("LEAF");
  });

  it("follows the product's main category only, so every way of reaching the product gives the same trail", async () => {
    storeWith(true);
    api.product.mockResolvedValue(publicProduct("middle"));
    const first = (await (await service()).getPublishedProductPage("acme", "p"))?.resource.category_path;
    vi.resetModules();
    const again = (await (await service()).getPublishedProductPage("acme", "p"))?.resource.category_path;
    expect(first).toEqual([{ name: "TOP", slug: "top" }, { name: "MIDDLE", slug: "middle" }]);
    expect(again).toEqual(first);
  });

  it("is left out, without asking for the tree, when navigation is off or the product has no category", async () => {
    storeWith(false);
    api.product.mockResolvedValue(publicProduct("leaf"));
    expect((await (await service()).getPublishedProductPage("acme", "p"))?.resource.category_path).toBeUndefined();
    vi.resetModules();
    storeWith(true);
    api.product.mockResolvedValue(publicProduct(undefined));
    const page = await (await service()).getPublishedProductPage("acme", "p");
    expect(page?.resource.category_path).toBeUndefined();
    expect(page?.resource.category_slug).toBeNull();
    expect(api.categories).not.toHaveBeenCalled();
  });
});
