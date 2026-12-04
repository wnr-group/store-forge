import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string; className?: string }) => h("img", { src: p.src, alt: p.alt, className: p.className }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

import { TemplateRenderer } from "@/components/storefront/engine/renderer";
import { PublishedView } from "@/components/storefront/published-view";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { accountDocument, cartDocument, categoriesDocument, categoryDocument, checkoutDocument, collectionsDocument, orderDocument, ordersDocument, productListDocument, wishlistDocument } from "@/lib/storefront/documents";
import { productPreset } from "@/lib/templates/presets";
import { sharedStoreBase } from "@/lib/storefront/paths";

vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

/**
 * Every link a storefront page renders, in every look, in both routing modes, for several tenants. On the shared address every
 * internal link must stay under that tenant's /s/{slug}; on the store's own address (base "") and in the editor (base undefined)
 * no link may carry a /s/ prefix. External links, mailto: and fragments are never touched. The theme's saved settings hold root
 * paths only: the prefix is added at render time.
 */

const LOOK_THEMES: Record<string, Record<string, unknown> | undefined> = {
  standard: { settings: { colors: { primary: "#112233" } } },
  market: { settings: { brand: { look: "market" } } },
  sport: { settings: { brand: { look: "sport" } } },
  boutique: { settings: { brand: { look: "boutique" } } },
};
const TENANTS = ["prj-motors", "urban-nest", "zeta2"];

const EXTERNAL = ["https://example.com/brand", "mailto:hello@example.com", "tel:+911234567890", "#top"];

const n = (type: string, settings: Record<string, unknown> = {}, blocks: [string, ComponentNode][] = []): ComponentNode => ({ type, settings, blocks: Object.fromEntries(blocks), block_order: blocks.map(([id]) => id) });
const doc = (sections: [string, ComponentNode][]): TemplateDocument => ({ schemaVersion: 1, layout: "classic", sections: Object.fromEntries(sections), order: sections.map(([id]) => id) }) as unknown as TemplateDocument;
const link = (label: string, url: string) => n("link", { label, url });

/** The merchant's saved header, footer and announcement: internal links as root paths, plus links that must stay as they are. */
const header = doc([
  ["header", n("header", {}, [["l1", link("Sale", "/collections/sale")], ["l2", link("Oils", "/categories/engine-oil?sort=price#list")], ["l3", link("Brand", EXTERNAL[0])], ["l4", link("Top", "#top")], ["b1", n("button", { label: "Shop now", link: "/products" })]])],
]);
const announcement = doc([["bar", n("announcement-bar", { text: "Free shipping", link: "/collections/free-shipping" })]]);
const footer = doc([
  ["footer", n("footer", {}, [["col", n("link-column", { title: "Help" }, [["f1", link("Contact", "/contact")], ["f2", link("Mail us", EXTERNAL[1])], ["f3", link("Call", EXTERNAL[2])]])]])],
]);

/** A home page made of theme-configurable sections. */
const home = doc([
  ["hero", n("hero", { heading: "Welcome" }, [["btn", n("button", { label: "Browse", link: "/collections/new" })]])],
  ["promo", n("promotional-banner", { title: "Deal", link: "/collections/deals" })],
  ["text", n("rich-text", {}, [["t", n("text", { content: "Read [our story](/about), [the FAQ](/pages/faq?x=1#q2), [our partner](https://example.com/partner) or [jump](#top)." })]])],
  ["iwt", n("image-with-text", {}, [["b", n("button", { label: "Browse", link: "/collections" })], ["m", n("button", { label: "Email", link: "mailto:hello@example.com" })]])],
  ["cols", n("multicolumn", {}, [["c1", n("column", { title: "Brakes", linkLabel: "Shop brakes", linkUrl: "/categories/brakes" })]])],
  ["collections", n("collection-list", {})],
  ["featured", n("featured-collection", { collection: "sale", showViewAll: true })],
  ["grid", n("product-grid", { columns: 4 })],
]);

const products = ["brake-pad", "oil-filter"].map((slug) => ({ name: `P ${slug}`, slug, short_description: null, price_minor: 1000, compare_at_price_minor: null, image_path: null, available: true }));
const collections = [{ id: "c1", name: "Sale", slug: "sale", description: null, image_path: null, product_count: 2 }];
const category = (slug: string) => ({ id: `id-${slug}`, name: `Cat ${slug}`, slug, description: null, image_path: null, product_count: 1, children: [] });

const PAGES: Record<string, { document: TemplateDocument; resource?: Record<string, unknown>; path: string }> = {
  home: { document: home, path: "/" },
  products: { document: productListDocument("All products"), resource: { products }, path: "/products" },
  search: { document: productListDocument("Search: oil", "1 result"), resource: { products }, path: "/search" },
  collections: { document: collectionsDocument(), path: "/collections" },
  categories: { document: categoriesDocument(), resource: { kind: "category-index", children: [category("brakes"), category("engine")] }, path: "/categories" },
  category: { document: categoryDocument(), resource: { kind: "category", id: "id-brakes", name: "Brakes", slug: "brakes", products, children: [category("pads")], breadcrumb: [{ name: "Parts", slug: "parts" }, { name: "Brakes", slug: "brakes" }] }, path: "/categories/brakes" },
  product: { document: productPreset, resource: { ...products[0], category_path: [{ name: "Parts", slug: "parts" }, { name: "Brakes", slug: "brakes" }] }, path: "/products/brake-pad" },
  cart: { document: cartDocument(), path: "/cart" },
  wishlist: { document: wishlistDocument(), path: "/wishlist" },
  checkout: { document: checkoutDocument(), path: "/checkout" },
  orders: { document: ordersDocument(), path: "/orders" },
  order: { document: orderDocument(), resource: { orderNumber: 7 }, path: "/orders/7" },
  login: { document: accountDocument(), resource: { view: "login", next: "/checkout" }, path: "/account/login" },
  register: { document: accountDocument(), resource: { view: "register", next: "/account/orders" }, path: "/account/register" },
  account: { document: accountDocument(), resource: { view: "home" }, path: "/account" },
  accountOrders: { document: accountDocument(), resource: { view: "orders" }, path: "/account/orders" },
  accountOrder: { document: accountDocument(), resource: { view: "order", orderNumber: 7 }, path: "/account/orders/7" },
  addresses: { document: accountDocument(), resource: { view: "addresses" }, path: "/account/addresses" },
};

const store = (slug: string) => ({ name: "Store", slug, currency: "INR", description: null, logo_path: null, products });

function render(page: keyof typeof PAGES, theme: Record<string, unknown> | undefined, basePath: string | undefined, slug: string, mode: "public" | "editor" = "public") {
  const { document, resource, path } = PAGES[page];
  nav.pathname = `${basePath ?? ""}${path === "/" ? "" : path}` || "/";
  return renderToStaticMarkup(
    createElement(TemplateRenderer, {
      document,
      mode,
      context: { store: store(slug), collections, collectionProducts: { sale: products }, resource, theme, groupHeader: header, groupFooter: footer, groupAnnouncement: announcement, basePath } as never,
    }),
  );
}

/** Every href and form action in the markup, HTML entities decoded. */
const targets = (html: string): string[] =>
  [...html.matchAll(/\s(?:href|action)="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"'));
const internal = (t: string) => t.startsWith("/") && !t.startsWith("//") && !t.startsWith("/\\");
/** Static files (images, fonts) are not page links. */
const isAsset = (t: string) => /^\/(themes|_next|fonts|images)\//.test(t) || /\.(svg|png|jpe?g|webp|gif|ico|woff2?)(\?|$)/.test(t);

beforeEach(() => {
  nav.pathname = "/";
});

describe("shared address: every internal link stays under the tenant's /s/{slug}", () => {
  for (const slug of TENANTS) {
    const base = sharedStoreBase(slug);
    for (const [look, theme] of Object.entries(LOOK_THEMES)) {
      for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
        it(`${slug} · ${look} · ${page}`, () => {
          const html = render(page, theme, base, slug);
          const links = targets(html).filter((t) => internal(t) && !isAsset(t));
          expect(links.length, "renders internal links").toBeGreaterThan(0);
          for (const t of links) {
            expect(t === base || t.startsWith(`${base}/`) || t.startsWith(`${base}?`) || t.startsWith(`${base}#`), t).toBe(true);
            expect(t.slice(base.length), `${t} is prefixed twice`).not.toMatch(/^\/s\//);
          }
          // Theme-configured links that are not store paths are written exactly as saved.
          for (const ext of EXTERNAL.filter((e) => e !== EXTERNAL[2] || page !== "home")) {
            if (html.includes(ext.replace(/&/g, "&amp;"))) expect(targets(html)).toContain(ext);
          }
          expect(targets(html).some((t) => t.startsWith("//"))).toBe(false);
        });
      }
    }
  }
});

describe("store's own address (base \"\"): no link carries a /s/ prefix", () => {
  for (const slug of TENANTS.slice(0, 2)) {
    for (const [look, theme] of Object.entries(LOOK_THEMES)) {
      for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
        it(`${slug} · ${look} · ${page}`, () => {
          const links = targets(render(page, theme, "", slug)).filter(internal);
          expect(links.length).toBeGreaterThan(0);
          for (const t of links) expect(t, t).not.toMatch(/^\/s\//);
        });
      }
    }
  }
});

describe("theme-configured links are written for the current address at render time", () => {
  for (const [look, theme] of Object.entries(LOOK_THEMES)) {
    it(`${look}: header menu, button, announcement, footer and rich text`, () => {
      const shared = targets(render("home", theme, "/s/zeta2", "zeta2"));
      const own = targets(render("home", theme, "", "zeta2"));
      const saved = ["/collections/sale", "/categories/engine-oil?sort=price#list", "/contact", "/collections/free-shipping", "/products", "/collections/deals", "/collections/new"];
      // Each look shows its own selection of the saved links (Market, for one, shows the store's collections in place of the
      // menu while it has any); whatever a look shows on the store's own address, it shows prefixed on the shared one.
      const shown = saved.filter((s) => own.includes(s));
      expect(shown.length, look).toBeGreaterThanOrEqual(3);
      for (const s of shown) {
        expect(shared, s).toContain(`/s/zeta2${s}`);
        expect(shared, s).not.toContain(s);
      }
      // External links the look shows are written exactly as saved in both modes.
      const externals = EXTERNAL.filter((e) => own.includes(e));
      expect(externals.length, look).toBeGreaterThanOrEqual(1);
      for (const ext of externals) expect(shared, ext).toContain(ext);
    });
  }

  it("rich-text links: root paths prefixed, external and fragments kept", () => {
    const shared = targets(render("home", LOOK_THEMES.standard, "/s/zeta2", "zeta2"));
    expect(shared).toContain("/s/zeta2/about");
    expect(shared).toContain("/s/zeta2/pages/faq?x=1#q2");
    expect(shared).toContain("https://example.com/partner");
    expect(shared).toContain("#top");
    const own = targets(render("home", LOOK_THEMES.standard, "", "zeta2"));
    expect(own).toContain("/about");
    expect(own).toContain("/pages/faq?x=1#q2");
  });

  it("does not change the saved theme documents", () => {
    const before = JSON.stringify({ header, footer, announcement, home });
    render("home", LOOK_THEMES.market, "/s/zeta2", "zeta2");
    expect(JSON.stringify({ header, footer, announcement, home })).toBe(before);
  });
});

describe("hardcoded storefront links in both modes", () => {
  it.each(Object.keys(LOOK_THEMES))("%s: home, cart, wishlist and account links", (look) => {
    const theme = LOOK_THEMES[look];
    for (const [base, slug] of [["/s/prj-motors", "prj-motors"], ["", "prj-motors"], ["/s/urban-nest", "urban-nest"]] as const) {
      const all = Object.keys(PAGES).flatMap((p) => targets(render(p as keyof typeof PAGES, theme, base, slug)));
      expect(all, `${look} ${base} home`).toContain(base || "/");
      for (const path of ["/products/brake-pad"]) expect(all, `${look} ${base}${path}`).toContain(`${base}${path}`);
    }
  });

  it("the search form posts to the tenant's own /search", () => {
    for (const look of ["market", "sport", "boutique"]) {
      const html = render("search", LOOK_THEMES[look], "/s/urban-nest", "urban-nest");
      expect(html, look).toContain('action="/s/urban-nest/search"');
      expect(render("search", LOOK_THEMES[look], "", "urban-nest"), look).toContain('action="/search"');
    }
  });

  it("the sign-in page links to registration with a store-relative next", () => {
    for (const look of ["market", "sport", "boutique", "standard"]) {
      expect(targets(render("login", LOOK_THEMES[look], "/s/prj-motors", "prj-motors")), look).toContain("/s/prj-motors/account/register?next=%2Fcheckout");
      expect(targets(render("login", LOOK_THEMES[look], "", "prj-motors")), look).toContain("/account/register?next=%2Fcheckout");
    }
  });
});

describe("active navigation uses the store-relative path", () => {
  it("the account menu marks the current page on the shared address and on the store's own address", () => {
    for (const base of ["/s/prj-motors", "", "/s/urban-nest"]) {
      const html = render("accountOrders", LOOK_THEMES.boutique, base, "x");
      const current = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>([^<]*)</g)].map((m) => m[1]);
      expect(current, base).toEqual(["Orders"]);
    }
  });

  it("the Market bottom bar and Sport menu highlight the same item in both modes", () => {
    for (const look of ["market", "sport"]) {
      const own = render("collections", LOOK_THEMES[look], "", "urban-nest");
      const shared = render("collections", LOOK_THEMES[look], "/s/urban-nest", "urban-nest");
      const marks = (html: string) => (html.match(/aria-current="page"/g) ?? []).length;
      expect(marks(shared), look).toBe(marks(own));
    }
  });
});

describe("editor preview is unchanged (basePath undefined)", () => {
  for (const [look, theme] of Object.entries(LOOK_THEMES)) {
    it(`${look}: links stay root-relative and product-grid cards stay unlinked`, () => {
      for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
        for (const t of targets(render(page, theme, undefined, "prj-motors", "editor")).filter(internal)) expect(t, `${page} ${t}`).not.toMatch(/^\/s\//);
      }
      const grid = doc([["grid", n("product-grid", { columns: 4 })]]);
      const html = renderToStaticMarkup(createElement(TemplateRenderer, { document: grid, mode: "editor", context: { store: store("prj-motors"), collections, theme } as never }));
      expect(targets(html).filter((t) => t.startsWith("/products/"))).toEqual([]);
    });
  }
});

describe("PublishedView passes its basePath to the page", () => {
  it.each([["/s/prj-motors"], ["/s/zeta2"], [""]])("basePath %j", (basePath) => {
    const html = renderToStaticMarkup(
      createElement(PublishedView, { store: store("x") as never, frame: { layout: { theme: LOOK_THEMES.market, groups: { header } }, collections } as never, basePath, document: productListDocument("All products"), resource: { products } }),
    );
    expect(targets(html)).toContain(`${basePath}/products/brake-pad`);
    expect(targets(html)).toContain(`${basePath}/collections/sale`);
  });
});
