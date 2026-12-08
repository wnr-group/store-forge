import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The /categories routes. With category navigation off, /categories is exactly what it was before (a content page the store wrote
 * there, or not found) and /categories/<slug> is not found; with it on, both render the category pages through PublishedView.
 */

const svc = { index: vi.fn(), page: vi.fn() };
vi.mock("@/services/storefront.service", () => ({ getCategoryIndexPage: (...a: unknown[]) => svc.index(...a), getCategoryPage: (...a: unknown[]) => svc.page(...a), getPublishedTheme: async () => null }));
const content = { view: vi.fn<(props: unknown) => null>(() => null), meta: vi.fn<(slug: string, pageSlug: string) => Promise<{ title: string }>>(async () => ({ title: "From the content page" })) };
vi.mock("@/components/storefront/content-page", () => ({ ContentPageView: (p: unknown) => content.view(p), contentPageMetadata: (slug: string, pageSlug: string) => content.meta(slug, pageSlug) }));
vi.mock("@/components/storefront/published-view", () => ({ PublishedView: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const store = { name: "Store", slug: "acme" };
const frame = { layout: { theme: null, groups: {} }, collections: [] };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/categories", () => {
  it("while off, gives way to the store's content page of the same address (page and title)", async () => {
    svc.index.mockResolvedValue(null);
    const { default: Page, generateMetadata } = await import("@/app/s/[slug]/categories/page");
    const el = (await Page(params({ slug: "acme" }))) as { props: { slug: string; pageSlug: string } };
    expect(el.props).toEqual({ slug: "acme", pageSlug: "categories" });
    expect(await generateMetadata(params({ slug: "acme" }))).toEqual({ title: "From the content page" });
    expect(content.meta).toHaveBeenCalledWith("acme", "categories");
  });

  it("while on, renders the category index", async () => {
    svc.index.mockResolvedValue({ store, frame, resource: { kind: "category-index", children: [] } });
    const { default: Page, generateMetadata } = await import("@/app/s/[slug]/categories/page");
    const el = (await Page(params({ slug: "acme" }))) as { props: { document: { order: string[]; sections: Record<string, { type: string }> }; resource: unknown } };
    expect(Object.values(el.props.document.sections).map((s) => s.type)).toEqual(["category-browser"]);
    expect(el.props.resource).toEqual({ kind: "category-index", children: [] });
    expect((await generateMetadata(params({ slug: "acme" }))).title).toBe("Categories");
    expect(content.view).not.toHaveBeenCalled();
  });

  it("an uppercase store address is not found", async () => {
    const { default: Page } = await import("@/app/s/[slug]/categories/page");
    await expect(Page(params({ slug: "Acme" }))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("/categories/[categorySlug]", () => {
  const resource = (products: number, children: number) => ({
    kind: "category",
    name: "One",
    slug: "one",
    description: "Text",
    products: Array.from({ length: products }, (_, i) => ({ slug: `p${i}` })),
    children: Array.from({ length: children }, (_, i) => ({ slug: `c${i}` })),
    breadcrumb: [],
  });
  const types = (el: unknown) => Object.values((el as { props: { document: { sections: Record<string, { type: string }> } } }).props.document.sections).map((s) => s.type);

  it("is not found while off, or for an unknown or hidden category", async () => {
    svc.page.mockResolvedValue(null);
    const { default: Page, generateMetadata } = await import("@/app/s/[slug]/categories/[categorySlug]/page");
    await expect(Page(params({ slug: "acme", categorySlug: "one" }))).rejects.toThrow("NEXT_NOT_FOUND");
    expect((await generateMetadata(params({ slug: "acme", categorySlug: "one" }))).title).toBe("Page not found");
  });

  it("shows subcategories and the category's own products together", async () => {
    svc.page.mockResolvedValue({ store, frame, resource: resource(2, 2) });
    const { default: Page, generateMetadata } = await import("@/app/s/[slug]/categories/[categorySlug]/page");
    expect(types(await Page(params({ slug: "acme", categorySlug: "one" })))).toEqual(["category-browser", "product-grid"]);
    expect(await generateMetadata(params({ slug: "acme", categorySlug: "one" }))).toEqual({ title: "One", description: "Text", openGraph: { title: "One | Store", description: "Text", siteName: "Store", type: "website" } });
    expect(svc.page).toHaveBeenCalledWith("acme", "one");
  });

  it("a category with only subcategories leads on to them; one with neither keeps the grid's empty state", async () => {
    const { default: Page } = await import("@/app/s/[slug]/categories/[categorySlug]/page");
    svc.page.mockResolvedValue({ store, frame, resource: resource(0, 3) });
    expect(types(await Page(params({ slug: "acme", categorySlug: "one" })))).toEqual(["category-browser"]);
    svc.page.mockResolvedValue({ store, frame, resource: resource(0, 0) });
    expect(types(await Page(params({ slug: "acme", categorySlug: "one" })))).toEqual(["category-browser", "product-grid"]);
    svc.page.mockResolvedValue({ store, frame, resource: resource(1, 0) });
    expect(types(await Page(params({ slug: "acme", categorySlug: "one" })))).toEqual(["category-browser", "product-grid"]);
  });
});
