import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeAddress } from "@/lib/tenant/host";
import { withStoreBase } from "@/lib/storefront/paths";

let hdrs: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(hdrs) }));

// Where a store is reached from the address the admin is on. The kind is decided by getStoreAddress (below) from the Host and the proxy's
// trusted store header; storeAddress itself is pure and knows nothing about any particular tenant or domain.

describe("storeAddress", () => {
  const store = { slug: "prj-motors", publicId: "6mehjr" };

  it("platform address, no root domain: the shared /s/{slug} path", () => {
    expect(storeAddress({ ...store, rootDomain: undefined, kind: "platform" })).toEqual({ kind: "platform", url: "/s/prj-motors", host: "prj-motors-6mehjr", basePath: "/s/prj-motors" });
  });

  it("platform address, root domain set: the generated store URL as before, in-store paths still under /s/{slug}", () => {
    expect(storeAddress({ ...store, rootDomain: "lvh.me:3000", kind: "platform" })).toEqual({ kind: "platform", url: "http://prj-motors-6mehjr.lvh.me:3000", host: "prj-motors-6mehjr.lvh.me:3000", basePath: "/s/prj-motors" });
  });

  it("generated store host: the same link and host as before, in-store paths at the root", () => {
    expect(storeAddress({ ...store, rootDomain: "store-forge.com", kind: "store-host", requestHost: "prj-motors-6mehjr.store-forge.com" })).toEqual({
      kind: "store-host",
      url: "https://prj-motors-6mehjr.store-forge.com",
      host: "prj-motors-6mehjr.store-forge.com",
      basePath: "",
    });
  });

  it.each([
    ["myspares.in", "prj-motors", "6mehjr"],
    ["www.electronics.com", "urban", "zqkod2"],
    ["shop.zeta.example", "zeta-home", null],
  ])("custom domain %s: the link is the root and the host shown is the domain itself", (domain, slug, publicId) => {
    for (const rootDomain of [undefined, "lvh.me:3000"]) {
      expect(storeAddress({ slug, publicId, rootDomain, kind: "custom-domain", requestHost: domain.toUpperCase() })).toEqual({ kind: "custom-domain", url: "/", host: domain, basePath: "" });
    }
  });

  it("a custom domain never produces an /s/{slug} link", () => {
    const a = storeAddress({ ...store, rootDomain: undefined, kind: "custom-domain", requestHost: "myspares.in" });
    expect(a.url).not.toContain("/s/");
    expect(a.basePath).toBe("");
  });

  it("custom domain without a request host falls back to the generated label rather than an empty host", () => {
    expect(storeAddress({ ...store, rootDomain: undefined, kind: "custom-domain" }).host).toBe("prj-motors-6mehjr");
  });
});

describe("the theme editor's View product path (withStoreBase over storeAddress.basePath)", () => {
  const path = (kind: "platform" | "store-host" | "custom-domain") => withStoreBase("/products/brake-pad", storeAddress({ slug: "prj-motors", publicId: "6mehjr", rootDomain: "lvh.me:3000", kind, requestHost: "myspares.in" }).basePath);
  it("platform: under /s/{slug}", () => expect(path("platform")).toBe("/s/prj-motors/products/brake-pad"));
  it("custom domain: at the root", () => expect(path("custom-domain")).toBe("/products/brake-pad"));
  it("generated store host: at the root", () => expect(path("store-host")).toBe("/products/brake-pad"));
});

describe("getStoreAddress (the request decides the kind)", () => {
  beforeEach(() => {
    hdrs = {};
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
  });
  const store = { slug: "prj-motors", publicId: "6mehjr" };

  it("custom domain (trusted store header, Host outside the root domain) -> root link and the domain as host", async () => {
    hdrs = { host: "myspares.in", "x-sf-store": "prj-motors" };
    const { getStoreAddress } = await import("@/lib/tenant/request");
    expect(await getStoreAddress(store)).toMatchObject({ kind: "custom-domain", url: "/", host: "myspares.in", basePath: "" });
  });

  it("a forged-looking header on the platform host is not enough once the Host is the store's own generated host", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    hdrs = { host: "prj-motors-6mehjr.lvh.me:3000", "x-sf-store": "prj-motors" };
    const { getStoreAddress } = await import("@/lib/tenant/request");
    expect(await getStoreAddress(store)).toMatchObject({ kind: "store-host", url: "http://prj-motors-6mehjr.lvh.me:3000", basePath: "" });
  });

  it("platform host with a root domain -> unchanged generated URL and /s/{slug} base", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    hdrs = { host: "lvh.me:3000" };
    const { getStoreAddress } = await import("@/lib/tenant/request");
    expect(await getStoreAddress(store)).toMatchObject({ kind: "platform", url: "http://prj-motors-6mehjr.lvh.me:3000", basePath: "/s/prj-motors" });
  });

  it("platform address without a root domain and without the store header -> /s/{slug}", async () => {
    hdrs = { host: "app.vercel.app" };
    const { getStoreAddress } = await import("@/lib/tenant/request");
    expect(await getStoreAddress(store)).toMatchObject({ kind: "platform", url: "/s/prj-motors", host: "prj-motors-6mehjr", basePath: "/s/prj-motors" });
  });
});
