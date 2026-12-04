import { describe, expect, it, vi } from "vitest";
import { sharedStoreBase, stripStoreBase, withStoreBase } from "@/lib/storefront/paths";

const headerValue = vi.hoisted(() => ({ current: null as string | null, throws: false }));
vi.mock("next/headers", () => ({
  headers: async () => {
    if (headerValue.throws) throw new Error("outside a request");
    return { get: (name: string) => (name === "x-sf-host-routed" ? headerValue.current : null) };
  },
}));

/**
 * Storefront links in both routing modes, for several tenants: nothing in the helpers knows any store. On a store's own address the
 * base is "" (links unchanged); on the shared address it is /s/{slug}; in the editor it is undefined (links unchanged).
 */

const SLUGS = ["prj-motors", "urban", "zeta-home-2", "a1b"];

describe("sharedStoreBase", () => {
  it.each(SLUGS)("is /s/%s", (slug) => {
    expect(sharedStoreBase(slug)).toBe(`/s/${slug}`);
  });
});

describe("withStoreBase on the shared address", () => {
  for (const slug of SLUGS) {
    const base = sharedStoreBase(slug);
    describe(base, () => {
      it.each([
        ["/products/brake-pad", `${base}/products/brake-pad`],
        ["/categories/engine/oil", `${base}/categories/engine/oil`],
        ["/collections/sale", `${base}/collections/sale`],
        ["/cart", `${base}/cart`],
        ["/checkout", `${base}/checkout`],
        ["/account/orders/12", `${base}/account/orders/12`],
        ["/wishlist", `${base}/wishlist`],
        ["/about", `${base}/about`],
      ])("prefixes %s", (href, expected) => {
        expect(withStoreBase(href, base)).toBe(expected);
      });

      it("maps the home page to the base itself", () => {
        expect(withStoreBase("/", base)).toBe(base);
        expect(withStoreBase("/?ref=nav", base)).toBe(`${base}?ref=nav`);
        expect(withStoreBase("/#products", base)).toBe(`${base}#products`);
      });

      it("keeps query strings and fragments", () => {
        expect(withStoreBase("/search?q=oil%20filter&cat=engine", base)).toBe(`${base}/search?q=oil%20filter&cat=engine`);
        expect(withStoreBase("/products#reviews", base)).toBe(`${base}/products#reviews`);
        expect(withStoreBase("/account/login?next=%2Fcheckout#top", base)).toBe(`${base}/account/login?next=%2Fcheckout#top`);
      });

      it("never prefixes twice", () => {
        for (const href of [base, `${base}/products/x`, `${base}?q=1`, `${base}#top`]) {
          expect(withStoreBase(href, base)).toBe(href);
          expect(withStoreBase(withStoreBase(href, base), base)).toBe(href);
        }
        const once = withStoreBase("/cart", base);
        expect(withStoreBase(once, base)).toBe(once);
      });

      it("does not mistake a longer path for the base", () => {
        expect(withStoreBase(`${base}x/products`, base)).toBe(`${base}${base}x/products`);
      });

      it.each([
        "https://example.com/products",
        "http://example.com",
        "mailto:hello@example.com",
        "tel:+911234567890",
        "#reviews",
        "#",
        "//evil.example/products",
        "/\\evil.example",
        "products/relative",
        "?q=1",
        "",
      ])("leaves %j unchanged", (href) => {
        expect(withStoreBase(href, base)).toBe(href);
      });
    });
  }

  it("keeps each tenant's links inside that tenant", () => {
    expect(withStoreBase("/cart", "/s/urban")).toBe("/s/urban/cart");
    expect(withStoreBase("/cart", "/s/prj-motors")).toBe("/s/prj-motors/cart");
    // Another store's shared path is not "already prefixed" for this one.
    expect(withStoreBase("/s/prj-motors/cart", "/s/urban")).toBe("/s/urban/s/prj-motors/cart");
  });
});

describe("withStoreBase on a store's own address and in the editor", () => {
  it.each(["", undefined, null])("base %j leaves every link unchanged", (base) => {
    for (const href of ["/", "/products/x", "/categories/a?x=1#y", "/cart", "https://example.com", "mailto:a@b.co", "#top", "//x.example"]) {
      expect(withStoreBase(href, base)).toBe(href);
    }
  });
});

describe("stripStoreBase", () => {
  it.each(SLUGS)("turns the shared address of %s into store-relative paths", (slug) => {
    const base = sharedStoreBase(slug);
    expect(stripStoreBase(base, base)).toBe("/");
    expect(stripStoreBase(`${base}/`, base)).toBe("/");
    expect(stripStoreBase(`${base}/account`, base)).toBe("/account");
    expect(stripStoreBase(`${base}/account/orders/7`, base)).toBe("/account/orders/7");
  });

  it("leaves paths that are not under the base, and every path without a base, unchanged", () => {
    expect(stripStoreBase("/s/urbanx/account", "/s/urban")).toBe("/s/urbanx/account");
    expect(stripStoreBase("/account", "/s/urban")).toBe("/account");
    expect(stripStoreBase("/account/orders", "")).toBe("/account/orders");
    expect(stripStoreBase("/account/orders", undefined)).toBe("/account/orders");
  });

  it("round-trips with withStoreBase", () => {
    for (const base of ["", "/s/urban", "/s/prj-motors"]) {
      for (const path of ["/", "/account", "/account/orders/3", "/products/x"]) {
        expect(stripStoreBase(withStoreBase(path, base), base)).toBe(path);
      }
    }
  });
});

describe("getStorefrontBasePath (server)", () => {
  const load = async () => (await import("@/lib/storefront/base-path")).getStorefrontBasePath;

  it.each(SLUGS)("is the shared base for %s when the proxy did not mark the request", async (slug) => {
    headerValue.current = null;
    headerValue.throws = false;
    expect(await (await load())(slug)).toBe(`/s/${slug}`);
  });

  it.each(SLUGS)("is the root for %s when the proxy served the store from its own address", async (slug) => {
    headerValue.current = "1";
    headerValue.throws = false;
    expect(await (await load())(slug)).toBe("");
  });

  it("only the exact value the proxy sets counts", async () => {
    headerValue.throws = false;
    for (const v of ["0", "true", "", "1 "]) {
      headerValue.current = v;
      expect(await (await load())("urban")).toBe("/s/urban");
    }
  });

  it("is the shared base outside a request", async () => {
    headerValue.throws = true;
    expect(await (await load())("urban")).toBe("/s/urban");
  });
});
