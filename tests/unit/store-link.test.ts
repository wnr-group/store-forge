import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => h("a", { href, ...rest }, children) };
});
const nav = vi.hoisted(() => ({ pathname: "/", replaced: [] as string[], pushed: [] as string[] }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (u: string) => nav.pushed.push(u), replace: (u: string) => nav.replaced.push(u), refresh: () => {} }),
  usePathname: () => nav.pathname,
}));

import { StorefrontContext } from "@/components/storefront/engine/context";
import { StoreLink, useStoreBase, useStoreHref, useStorePathname } from "@/components/storefront/store-link";
import { useSignInRedirect } from "@/components/storefront/account/account-shell";

/** Renders `children` as the storefront renderer would, for a store at `basePath` (undefined = editor, no provider = outside). */
const inStore = (basePath: string | undefined, children: ReactNode, provider = true) =>
  renderToStaticMarkup(provider ? createElement(StorefrontContext.Provider, { value: { store: { name: "S", slug: "s" }, basePath } as never }, children) : children);

beforeEach(() => {
  nav.pathname = "/";
  nav.replaced = [];
  nav.pushed = [];
});

describe("StoreLink", () => {
  it.each([
    ["/s/prj-motors", "/products/brake-pad", "/s/prj-motors/products/brake-pad"],
    ["/s/urban-nest", "/categories/a/b?x=1#y", "/s/urban-nest/categories/a/b?x=1#y"],
    ["/s/zeta2", "/", "/s/zeta2"],
    ["/s/zeta2", "/s/zeta2/cart", "/s/zeta2/cart"],
    ["", "/cart", "/cart"],
    ["", "/", "/"],
    [undefined, "/collections/sale", "/collections/sale"],
    ["/s/prj-motors", "https://example.com/x", "https://example.com/x"],
    ["/s/prj-motors", "mailto:a@b.co", "mailto:a@b.co"],
    ["/s/prj-motors", "#top", "#top"],
    ["/s/prj-motors", "//evil.example", "//evil.example"],
  ])("base %j: %s -> %s", (base, href, expected) => {
    expect(inStore(base, createElement(StoreLink, { href, className: "c" }, "go"))).toBe(`<a href="${expected.replace(/&/g, "&amp;")}" class="c">go</a>`);
  });

  it("outside a storefront renderer it is a plain link", () => {
    expect(inStore(undefined, createElement(StoreLink, { href: "/cart" }, "bag"), false)).toBe('<a href="/cart">bag</a>');
  });
});

describe("hooks", () => {
  function Probe() {
    const href = useStoreHref();
    return createElement("i", { "data-base": String(useStoreBase()), "data-path": useStorePathname(), "data-href": href("/account/login?next=%2Fcheckout") });
  }

  it("on the shared address: the base, a store-relative pathname and prefixed hrefs", () => {
    nav.pathname = "/s/urban-nest/account/orders";
    expect(inStore("/s/urban-nest", createElement(Probe))).toBe('<i data-base="/s/urban-nest" data-path="/account/orders" data-href="/s/urban-nest/account/login?next=%2Fcheckout"></i>');
    nav.pathname = "/s/urban-nest";
    expect(inStore("/s/urban-nest", createElement(Probe))).toContain('data-path="/"');
  });

  it("on the store's own address and in the editor: everything unchanged", () => {
    nav.pathname = "/account/orders";
    expect(inStore("", createElement(Probe))).toBe('<i data-base="" data-path="/account/orders" data-href="/account/login?next=%2Fcheckout"></i>');
    expect(inStore(undefined, createElement(Probe))).toBe('<i data-base="undefined" data-path="/account/orders" data-href="/account/login?next=%2Fcheckout"></i>');
  });
});

describe("sign-in redirect from an account page", () => {
  function Expired() {
    const redirect = useSignInRedirect();
    redirect({ ok: false, code: "UNAUTHENTICATED", error: "x" } as never);
    return null;
  }

  it.each([
    ["/s/prj-motors", "/s/prj-motors/account/orders", "/s/prj-motors/account/login?next=%2Faccount%2Forders"],
    ["/s/urban-nest", "/s/urban-nest/account/addresses", "/s/urban-nest/account/login?next=%2Faccount%2Faddresses"],
    ["", "/account/orders/7", "/account/login?next=%2Faccount%2Forders%2F7"],
  ])("base %j at %s goes to %s, with a store-relative next", (base, pathname, expected) => {
    nav.pathname = pathname;
    inStore(base, createElement(Expired));
    expect(nav.replaced).toEqual([expected]);
  });
});
