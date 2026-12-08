import { describe, expect, it } from "vitest";
import { defaultPageDocument } from "@/lib/storefront/pages";
import { isMiss, routeOf, viewForRoute } from "@/lib/themes/preview-pages";
import type { PreviewStoreData } from "@/lib/themes/types";

const doc = defaultPageDocument("products");
const data: PreviewStoreData = {
  store: { name: "S", slug: "s", description: null, logo_path: null, currency: "INR", products: [{ name: "A", slug: "a", short_description: null, price_minor: 100, compare_at_price_minor: null, image_path: null }] },
  collections: [{ id: "1", name: "C", slug: "c", description: null, image_path: null, product_count: 1 }],
  contentPages: [{ title: "Contact us", slug: "contact", body: "Write to us" }],
};
const docs = { index: doc, product: doc, collection: doc };

describe("preview navigation", () => {
  it("routes store links and ignores the rest", () => {
    expect(routeOf("/")).toEqual({ page: "home" });
    expect(routeOf("/collections/c")).toEqual({ page: "collection", slug: "c" });
    expect(routeOf("#top")).toBeNull();
    expect(routeOf("https://example.com")).toBeNull();
    expect(routeOf("mailto:a@b.c")).toBeNull();
  });
  it("opens the theme's pages with the store's data", () => {
    const p = viewForRoute({ page: "product", slug: "a" }, docs, null, data);
    expect(isMiss(p) ? null : p.resource?.slug).toBe("a");
    const c = viewForRoute({ page: "collection", slug: "c" }, docs, null, data);
    expect(isMiss(c) ? null : (c.resource?.products as unknown[]).length).toBe(1);
  });
  it("shows generated pages and the store's content pages", () => {
    expect(isMiss(viewForRoute({ page: "cart" }, docs, null, data))).toBe(false);
    const contact = viewForRoute({ page: "contact" }, docs, null, data);
    expect(isMiss(contact) ? "" : contact.label).toBe("Contact us");
    expect(isMiss(viewForRoute({ page: "content", slug: "nope" }, docs, null, data))).toBe(true);
  });
  it("says so when the theme lacks a page", () => {
    expect(isMiss(viewForRoute({ page: "product", slug: "a" }, { index: doc }, null, data))).toBe(true);
  });
});
