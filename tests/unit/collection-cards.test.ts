import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Pictures are served from the storage bucket; without its address a collection card draws no <img> at all.
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://storage.example.test");

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string; sizes?: string }) => h("img", { src: p.src, alt: p.alt, sizes: p.sizes }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));

import { CollectionListSection } from "@/components/storefront/engine/sections/collection-list";
import { BoutiqueCollectionList, boutiqueDesktopColumns, boutiqueTileSizes } from "@/components/storefront/engine/looks/boutique/collection-list";
import { MarketCollectionList } from "@/components/storefront/engine/looks/market/collection-list";
import { SportCollectionList } from "@/components/storefront/engine/looks/sport/collection-list";
import { COLLECTION_CARD_PARTS, cardKindOf, collectionCardPartSettings, countOnByDefault, readCollectionCardParts } from "@/lib/templates/card-parts";
import { getRegistry } from "@/lib/templates/registry/index";

const collections = [{ id: "c-1", name: "Summer Linen", slug: "summer-linen", description: null, image_path: "shop/a.jpg", product_count: 7 }];
const context = { store: { name: "S", slug: "s", currency: "INR", products: [] }, collections, mode: "editor" } as never;
const html = (node: { type: string; settings: Record<string, unknown>; blocks: object; block_order: string[] }, Section: React.ComponentType<never>) => renderToStaticMarkup(createElement(Section as never, { node, context, sectionId: "s1" }));
const node = (settings: Record<string, unknown>) => ({ type: "collection-list", settings, blocks: {}, block_order: [] });

describe("collection card settings", () => {
  it("every part is on unless chosen off; the count follows the look", () => {
    expect(readCollectionCardParts(undefined, true)).toEqual({ image: true, title: true, count: true });
    expect(readCollectionCardParts({ showTitle: false, showImage: false }, true)).toEqual({ image: false, title: false, count: true });
    expect(readCollectionCardParts({}, false).count).toBe(false);
    expect(readCollectionCardParts({ showProductCount: true }, false).count).toBe(true);
    expect(countOnByDefault("market")).toBe(false);
    expect(countOnByDefault("sport")).toBe(false);
    expect(countOnByDefault("boutique")).toBe(true);
    expect(countOnByDefault(undefined)).toBe(true);
  });

  it("is registered on the collection list with the product count reusing its own setting", () => {
    const ids = getRegistry().sections["collection-list"].settings.map((d) => d.id);
    for (const d of collectionCardPartSettings) expect(ids).toContain(d.id);
    expect(collectionCardPartSettings.map((d) => d.id)).toEqual(["showImage", "showTitle"]);
    expect(ids.filter((id) => id === "showProductCount")).toHaveLength(1);
    expect(COLLECTION_CARD_PARTS.map((p) => p.setting)).toEqual(["showImage", "showTitle", "showProductCount"]);
  });

  it("tells product cards from collection cards by section type", () => {
    expect(cardKindOf("product-grid")).toBe("product");
    expect(cardKindOf("collection-list")).toBe("collection");
    expect(cardKindOf("hero")).toBeNull();
    expect(cardKindOf(undefined)).toBeNull();
  });
});

describe("collection cards draw only the parts that are on", () => {
  const layouts: [string, React.ComponentType<never>, Record<string, unknown>][] = [
    ["standard grid", CollectionListSection as never, { layout: "grid" }],
    ["standard editorial", CollectionListSection as never, { layout: "editorial" }],
    ["boutique", BoutiqueCollectionList as never, {}],
    ["market tiles", MarketCollectionList as never, {}],
    ["market panel", MarketCollectionList as never, { layout: "grid", showProductCount: true }],
    ["sport compact", SportCollectionList as never, { showProductCount: true }],
    ["sport grid", SportCollectionList as never, { layout: "grid", showProductCount: true }],
    ["sport editorial", SportCollectionList as never, { layout: "editorial", showProductCount: true }],
  ];

  for (const [name, Section, base] of layouts) {
    it(`${name}: the card is marked with its collection so the editor can select it`, () => {
      const out = html(node(base), Section);
      expect(out.match(/data-sf-card/g)).toHaveLength(1);
      expect(out).toContain('data-sf-collection="c-1"');
    });

    it(`${name}: the name and the picture can be removed on their own`, () => {
      const on = html(node(base), Section);
      // The visible name, not the picture's alt text (which keeps the name for screen readers).
      expect(on).toMatch(/>Summer Linen</);
      expect(on).toContain("<img");
      const noName = html(node({ ...base, showTitle: false }), Section);
      expect(noName).not.toMatch(/>Summer Linen</);
      const noImage = html(node({ ...base, showImage: false }), Section);
      expect(noImage).not.toContain("<img");
      expect(noImage).toMatch(/>Summer Linen</);
    });
  }

  describe("the Maison (Boutique) collection grid is compact on desktop for every store", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c-${i}`, name: `Collection ${i}`, slug: `c-${i}`, description: null, image_path: `shop/${i}.jpg`, product_count: i }));
    const render = (n: number, columns: number) =>
      renderToStaticMarkup(createElement(BoutiqueCollectionList as never, { node: node({ columns }), context: { store: { name: "S", slug: "s", currency: "INR", products: [] }, collections: many(n), mode: "public" } as never }));

    it("the /collections page (six collections, three columns) shows all six in one desktop row, not three big tiles", () => {
      expect(boutiqueDesktopColumns(3, 6)).toBe(6);
      const out = render(6, 3);
      expect(out).toContain("lg:grid-cols-6");
      expect(out).not.toContain("lg:grid-cols-3");
    });

    it("the desktop tile is square and the phone and tablet tile keeps its 4:5 shape", () => {
      const out = render(6, 3);
      expect(out).toContain("aspect-[4/5]");
      expect(out).toContain("lg:aspect-square");
    });

    it("never goes below four columns from four collections, and leaves one to three collections as chosen", () => {
      expect(boutiqueDesktopColumns(2, 4)).toBe(4);
      expect(boutiqueDesktopColumns(3, 5)).toBe(5);
      expect(boutiqueDesktopColumns(3, 3)).toBe(3);
      expect(boutiqueDesktopColumns(3, 2)).toBe(2);
      expect(boutiqueDesktopColumns(2, 1)).toBe(2);
    });

    it("more than six collections fill rows of four to six without a lone last tile", () => {
      expect(boutiqueDesktopColumns(3, 7)).toBe(4);
      expect(boutiqueDesktopColumns(3, 9)).toBe(5);
      expect(boutiqueDesktopColumns(3, 13)).toBe(5);
      for (let n = 7; n <= 40; n++) {
        const c = boutiqueDesktopColumns(3, n);
        expect(c).toBeGreaterThanOrEqual(4);
        expect(c).toBeLessThanOrEqual(6);
      }
    });

    it("the same grid is used for any store: nothing depends on the store", () => {
      const a = renderToStaticMarkup(createElement(BoutiqueCollectionList as never, { node: node({ columns: 3 }), context: { store: { name: "A", slug: "a", currency: "INR", products: [] }, collections: many(6), mode: "public" } as never }));
      const b = renderToStaticMarkup(createElement(BoutiqueCollectionList as never, { node: node({ columns: 3 }), context: { store: { name: "B", slug: "b", currency: "USD", products: [] }, collections: many(6), mode: "public" } as never }));
      expect(a).toBe(b);
    });

    it("the image sizes follow the layout: the desktop share, the tablet share, then half the screen on a phone", () => {
      expect(boutiqueTileSizes(3, 6)).toBe("(min-width: 1024px) 17vw, (min-width: 768px) 34vw, 50vw");
      expect(boutiqueTileSizes(6, 6)).toBe("(min-width: 1024px) 17vw, (min-width: 640px) 34vw, 50vw");
      expect(boutiqueTileSizes(2, 2)).toBe("(min-width: 1024px) 50vw, 50vw");
      expect(render(6, 3)).toContain('sizes="(min-width: 1024px) 17vw, (min-width: 768px) 34vw, 50vw"');
    });

    it("links, names and counts are unchanged", () => {
      const out = render(6, 3);
      expect(out.match(/href="\/collections\/c-\d"/g)).toHaveLength(6);
      expect(out).toMatch(/>Collection 5</);
      expect(out).toContain("5 pieces");
    });
  });

  it("the product count still has its own switch", () => {
    expect(html(node({ layout: "grid", showProductCount: true }), CollectionListSection as never)).toContain("7 products");
    expect(html(node({ layout: "grid", showProductCount: false }), CollectionListSection as never)).not.toContain("7 products");
  });
});
