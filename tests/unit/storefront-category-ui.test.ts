import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string; className?: string }) => h("img", { src: p.src, alt: p.alt, className: p.className }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

import { CategoryBrowserSection } from "@/components/storefront/engine/sections/category-browser";
import { ProductGridSection } from "@/components/storefront/engine/sections/product-grid";
import { renderSectionComponent } from "@/components/storefront/engine/sections";
import { MarketProductGrid } from "@/components/storefront/engine/looks/market/product-grid";
import { SportProductGrid } from "@/components/storefront/engine/looks/sport/product-grid";
import { BoutiqueProductGrid } from "@/components/storefront/engine/looks/boutique/product-grid";
import { MarketMainProduct } from "@/components/storefront/engine/looks/market/main-product";
import { SportMainProduct } from "@/components/storefront/engine/looks/sport/main-product";
import { ProductCategoryBlock } from "@/components/storefront/engine/blocks/product-category";
import { activeCollectionOf, emptyListingTitle, listingCollections } from "@/components/storefront/engine/ui";
import type { CategoryDetailData, CategoryIndexData } from "@/components/storefront/engine/types";
import type { StorefrontCategory } from "@/lib/storefront/category-tree";

/**
 * The category pages render from data alone, at any depth, in every look; the product grids treat a category page as a category;
 * and a product page only links its category trail when it has one. Neutral names on purpose: no store's vocabulary is assumed.
 */

const THEMES = {
  market: { settings: { brand: { look: "market" } } },
  sport: { settings: { brand: { look: "sport" } } },
  boutique: { settings: { brand: { look: "boutique" } } },
} as const;

const cat = (slug: string, children: StorefrontCategory[] = [], extra: Partial<StorefrontCategory> = {}): StorefrontCategory => ({ id: `id-${slug}`, name: `Name ${slug}`, slug, description: null, image_path: null, product_count: 0, children, ...extra });
const card = (slug: string) => ({ name: `Product ${slug}`, slug, short_description: null, price_minor: 1000, compare_at_price_minor: null, image_path: null, available: true });
const node = (type: string) => ({ type, settings: {}, blocks: {}, block_order: [] }) as never;
const ctx = (resource: unknown, theme: unknown = THEMES.market, extra: Record<string, unknown> = {}) =>
  ({ store: { name: "Store", slug: "s", currency: "INR" }, theme, mode: "public", basePath: "", resource, collections: [{ id: "c1", name: "A collection", slug: "same-slug" }], ...extra }) as never;

const detail = (extra: Partial<CategoryDetailData> = {}): CategoryDetailData => ({
  kind: "category",
  id: "id-same-slug",
  name: "Name same-slug",
  slug: "same-slug",
  description: "Line one",
  image_path: null,
  products: [card("p1")],
  children: [cat("child-a", [], { image_path: "tenant/categories/id-child-a/a.png" }), cat("child-b")],
  breadcrumb: [{ name: "Name l1", slug: "l1" }, { name: "Name l2", slug: "l2" }, { name: "Name l3", slug: "l3" }, { name: "Name l4", slug: "l4" }, { name: "Name same-slug", slug: "same-slug" }],
  ...extra,
});

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("category browser section", () => {
  it("draws the trail from Home down, linking every ancestor and not the current category, at any depth", () => {
    const out = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(detail()) }));
    expect(out).toContain('aria-label="Breadcrumb"');
    expect(out).toMatch(/href="\/"[^>]*>Home<\/a>/);
    for (const s of ["l1", "l2", "l3", "l4"]) expect(out).toMatch(new RegExp(`href="/categories/${s}"[^>]*>Name ${s}</a>`));
    expect(out).toMatch(/aria-current="page"[^>]*>Name same-slug</);
    expect(out).not.toContain('href="/categories/same-slug"');
  });

  it("shows the category's name, description and a linked tile per subcategory, with its picture or a placeholder", () => {
    const out = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(detail()) }));
    expect(out).toContain("<h1");
    expect(out).toContain("Line one");
    expect(out).toContain('href="/categories/child-a"');
    expect(out).toContain('href="/categories/child-b"');
    expect(out).toContain("tenant/categories/id-child-a/a.png");
  });

  it("a category without subcategories has no tiles (its products are the grid's)", () => {
    const out = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(detail({ children: [] })) }));
    expect(out).not.toContain("data-sf-category");
  });

  it("the index lists the top-level categories under Home › Categories, and says so when there are none", () => {
    const index: CategoryIndexData = { kind: "category-index", children: [cat("first"), cat("second")] };
    const out = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(index) }));
    expect(out).toMatch(/aria-current="page"[^>]*>Categories</);
    expect(out).toContain('href="/categories/first"');
    expect(out).toContain('href="/categories/second"');
    const empty = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx({ kind: "category-index", children: [] }) }));
    expect(empty).toContain("No categories to show yet.");
  });

  it("roots links at the base path and draws nothing without a category resource", () => {
    expect(html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(detail(), THEMES.market, { basePath: "/x" }) }))).toContain('href="/x/categories/l1"');
    expect(html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx({ slug: "a-collection", products: [] }) }))).toBe("");
  });

  it("is the same shared section in every look", () => {
    for (const theme of Object.values(THEMES)) {
      const out = renderToStaticMarkup(createElement("div", null, renderSectionComponent(node("category-browser"), ctx(detail(), theme), "s1")));
      expect(out).toContain('href="/categories/child-a"');
    }
  });
});

describe("product grids on a category page", () => {
  const collectionPage = { slug: "same-slug", name: "A collection", products: [card("p1")] };

  it("helpers: a category is never the active collection and offers no collection filter; collections behave as before", () => {
    expect(activeCollectionOf(detail())).toBeNull();
    expect(activeCollectionOf(collectionPage)).toBe("same-slug");
    expect(activeCollectionOf(undefined)).toBeNull();
    expect(listingCollections({ resource: detail(), collections: [{ slug: "same-slug", name: "A" }] })).toEqual([]);
    expect(listingCollections({ resource: collectionPage, collections: [{ slug: "same-slug", name: "A" }] })).toEqual([{ slug: "same-slug", name: "A" }]);
    expect(emptyListingTitle(detail())).toBe("Nothing in this category yet");
    expect(emptyListingTitle(collectionPage)).toBe("Nothing in this collection yet");
    expect(emptyListingTitle(undefined)).toBeUndefined();
  });

  for (const [look, Grid] of [["market", MarketProductGrid], ["sport", SportProductGrid], ["boutique", BoutiqueProductGrid]] as const) {
    it(`${look}: lists the category's products and marks no collection, even one sharing its slug`, () => {
      const out = html(createElement(Grid, { node: node("product-grid"), context: ctx(detail(), THEMES[look]) }));
      expect(out).toContain("Product p1");
      expect(out).toContain('href="/products/p1"');
      expect(out).not.toContain('href="/collections/same-slug"');
      expect(out).not.toMatch(/aria-current="page"/);
    });

    it(`${look}: a collection page still marks its collection`, () => {
      const out = html(createElement(Grid, { node: node("product-grid"), context: ctx(collectionPage, THEMES[look]) }));
      expect(out).toContain('href="/collections/same-slug"');
      expect(out).toMatch(/<a href="\/collections\/same-slug" aria-current="page"/);
    });

    it(`${look}: an empty category says so in category words`, () => {
      const out = html(createElement(Grid, { node: node("product-grid"), context: ctx(detail({ products: [] }), THEMES[look]) }));
      expect(out).toContain("Nothing in this category yet");
    });
  }

  it("the shared grid says so in category words too", () => {
    const out = html(createElement(ProductGridSection, { node: node("product-grid"), context: ctx(detail({ products: [] }), { settings: { colors: { primary: "#112233" } } }) }));
    expect(out).toContain("Nothing in this category yet");
  });
});

describe("product page category trail", () => {
  const product = (extra: Record<string, unknown> = {}) => ({ name: "Thing", slug: "thing", price_minor: 1000, category: "Name l3", images: [], options: [], variants: [], ...extra });
  const path = [{ name: "Name l1", slug: "l1" }, { name: "Name l2", slug: "l2" }, { name: "Name l3", slug: "l3" }];

  for (const [look, Main] of [["market", MarketMainProduct], ["sport", SportMainProduct]] as const) {
    it(`${look}: links each category of the path when there is one`, () => {
      const out = html(createElement(Main, { node: node("main-product"), context: ctx(product({ category_path: path }), THEMES[look]) }));
      for (const c of path) expect(out).toContain(`href="/categories/${c.slug}"`);
    });

    it(`${look}: keeps the plain category name, unlinked, without a path (navigation off or category hidden)`, () => {
      const out = html(createElement(Main, { node: node("main-product"), context: ctx(product(), THEMES[look]) }));
      expect(out).toContain("Name l3");
      expect(out).not.toContain("/categories/");
    });
  }

  it("the category block links the category itself only when its path is known", () => {
    const block = { type: "product-category", settings: {}, blocks: {}, block_order: [] } as never;
    expect(html(createElement(ProductCategoryBlock, { node: block, context: ctx(product({ category_path: path })) }))).toContain('href="/categories/l3"');
    expect(html(createElement(ProductCategoryBlock, { node: block, context: ctx(product()) }))).toContain('href="/collections"');
  });
});

describe("product page breadcrumb: Home, every category, then the product", () => {
  const product = (extra: Record<string, unknown> = {}) => ({ name: "Thing", slug: "thing", price_minor: 1000, category: "Name l3", images: [], options: [], variants: [], ...extra });
  const deep = ["l1", "l2", "l3", "l4", "l5", "l6"].map((s) => ({ name: `Name ${s}`, slug: s }));
  const LOOKS = { standard: { settings: {} }, ...THEMES } as const;
  /** The page as the look draws it, and its breadcrumb alone (null when there is none). */
  const page = (theme: unknown, resource: unknown, extra: Record<string, unknown> = {}) => {
    const out = renderToStaticMarkup(createElement("div", null, renderSectionComponent(node("main-product"), ctx(resource, theme, extra), "s1")));
    return { out, trail: out.match(/<nav aria-label="Breadcrumb"[\s\S]*?<\/nav>/)?.[0] ?? null };
  };
  const inOrder = (text: string, parts: string[]) => {
    const at = parts.map((p) => text.indexOf(p));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  };

  for (const [look, theme] of Object.entries(LOOKS)) {
    it(`${look}: a nested trail at any depth links Home and every category in order, and ends on the product, not linked`, () => {
      const { trail } = page(theme, product({ category_path: deep }));
      expect(trail).not.toBeNull();
      inOrder(trail!, ['href="/"', ...deep.map((c) => `href="/categories/${c.slug}"`), "Thing"]);
      expect(trail).toMatch(/href="\/"[^>]*>Home<\/a>/);
      for (const c of deep) expect(trail).toMatch(new RegExp(`href="/categories/${c.slug}"[^>]*>${c.name}</a>`));
      expect(trail).toMatch(/aria-current="page"[^>]*>Thing<\/span>/);
      expect(trail).not.toContain("/products/thing");
      expect(trail).not.toContain(">Shop<");
      expect(trail).toContain('aria-hidden="true"');
    });

    it(`${look}: a top-level category gives Home › category › product`, () => {
      const { trail } = page(theme, product({ category_path: [{ name: "Name top", slug: "top" }] }));
      inOrder(trail!, ['href="/"', 'href="/categories/top"', "Thing"]);
      expect(trail!.match(/<a /g)).toHaveLength(2);
    });

    it(`${look}: roots the trail at the store's base path`, () => {
      const { trail } = page(theme, product({ category_path: deep.slice(0, 2) }), { basePath: "/s/acme" });
      expect(trail).toMatch(/href="\/s\/acme"[^>]*>Home<\/a>/);
      expect(trail).toContain('href="/s/acme/categories/l1"');
      expect(trail).toContain('href="/s/acme/categories/l2"');
    });

    it(`${look}: wraps on small screens and truncates a long product name`, () => {
      const { trail } = page(theme, product({ name: "A very long product name ".repeat(6), category_path: deep }));
      expect(trail).toContain("flex-wrap");
      expect(trail).toMatch(/class="[^"]*truncate[^"]*"[^>]*>A very long/);
    });
  }

  it("standard and boutique: no category trail (navigation off, no category, category hidden or tree unavailable) means no breadcrumb, exactly as before", () => {
    for (const theme of [LOOKS.standard, LOOKS.boutique]) {
      for (const resource of [product(), product({ category: null }), product({ category_path: [] })]) {
        const { out, trail } = page(theme, resource);
        expect(trail).toBeNull();
        expect(out).not.toContain("/categories/");
      }
    }
  });

  it("market without a trail keeps Home › Shop › category name › product", () => {
    const { trail } = page(LOOKS.market, product());
    inOrder(trail!, [">Home<", 'href="/products"', ">Shop<", "Name l3", "Thing"]);
    expect(trail).not.toContain("/categories/");
  });

  it("sport without a trail keeps Shop › category name › product, with no Home", () => {
    const { trail } = page(LOOKS.sport, product());
    inOrder(trail!, ['href="/products"', ">Shop<", "Name l3", "Thing"]);
    expect(trail).not.toContain(">Home<");
    expect(trail).not.toContain("/categories/");
  });

  it("the category page trail is unchanged: the current category ends it, not linked", () => {
    const out = html(createElement(CategoryBrowserSection, { node: node("category-browser"), context: ctx(detail({ breadcrumb: [{ name: "Name l1", slug: "l1" }, { name: "Name l2", slug: "l2" }] })) }));
    expect(out).toContain('href="/categories/l1"');
    expect(out).not.toContain('href="/categories/l2"');
    expect(out).toMatch(/aria-current="page"[^>]*>Name l2</);
  });

  it("products still link to their product pages and collections to their collection pages", () => {
    const grid = html(createElement(MarketProductGrid, { node: node("product-grid"), context: ctx({ slug: "same-slug", name: "A collection", products: [card("p1")] }) }));
    expect(grid).toContain('href="/products/p1"');
    expect(grid).toContain('href="/collections/same-slug"');
  });
});
