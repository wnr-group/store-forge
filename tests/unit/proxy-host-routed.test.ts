import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { proxy } from "@/proxy";
import { clearStoreHostCache } from "@/lib/tenant/resolve-host";

/**
 * The proxy alone decides whether a storefront request is on a store's own address (store host or verified custom domain: links at
 * the root) or on the platform's shared /s/{slug} address (links under /s/{slug}). It tells the page with `x-sf-host-routed: 1`
 * on the rewritten request, and a browser can never set or keep that header. Several tenants on purpose: nothing is per-store.
 */

const HEADER = "x-sf-host-routed";
/** slug -> public id, as the API knows them. */
const STORES: Record<string, string> = { urban: "zqkod2", "mart-com": "mk9x2t", "prj-motors": "6mehjr", "zeta-home": "q1w2e3" };
const DOMAINS: Record<string, string> = { "www.electronics.com": "urban", "shop.zeta.example": "zeta-home" };

const found = (data: object) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
const missing = () => new Response(JSON.stringify({ success: false }), { status: 404 });
const api = vi.fn(async (url: string) => {
  if (url.includes("/public/domains/")) {
    const slug = DOMAINS[decodeURIComponent(url.split("/public/domains/")[1])];
    return slug ? found({ slug, publicId: STORES[slug] }) : missing();
  }
  if (url.includes("/public/hosts/")) {
    const label = decodeURIComponent(url.split("/public/hosts/")[1]);
    const slug = Object.keys(STORES).find((s) => `${s}-${STORES[s]}` === label);
    return slug ? found({ slug, publicId: STORES[slug] }) : missing();
  }
  return missing();
});

const request = (host: string, path = "/", headers: Record<string, string> = {}) => new NextRequest(`http://${host}${path}`, { headers: { host, ...headers } });
const rewrittenPath = (res: Response) => {
  const to = res.headers.get("x-middleware-rewrite");
  return to ? new URL(to).pathname : null;
};
/** The request headers the proxy forwards upstream: the full list it overrides, and the value it gives one of them. */
const forwarded = (res: Response) => (res.headers.get("x-middleware-override-headers") ?? "").split(",").map((h) => h.trim()).filter(Boolean);
const forwardedValue = (res: Response, name: string) => res.headers.get(`x-middleware-request-${name}`);
/** True when the page will see `x-sf-host-routed: 1`. */
const hostRouted = (res: Response) => forwarded(res).includes(HEADER) && forwardedValue(res, HEADER) === "1";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "a".repeat(30));
  vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://lvh.me:3000");
  vi.stubEnv("API_BASE_URL", "http://api.test/api/v1");
  vi.stubEnv("AUTH_BFF_SECRET", "s".repeat(40));
  api.mockClear();
  clearStoreHostCache();
  vi.stubGlobal("fetch", api);
});
afterEach(() => vi.unstubAllGlobals());

describe("store hosts are marked as host-routed", () => {
  it.each([
    ["prj-motors-6mehjr.lvh.me:3000", "/products/brake-pad", "/s/prj-motors/products/brake-pad"],
    ["urban-zqkod2.lvh.me:3000", "/", "/s/urban"],
    ["mart-com-mk9x2t.lvh.me:3000", "/categories/tools?x=1", "/s/mart-com/categories/tools"],
    ["zeta-home-q1w2e3.lvh.me:3000", "/cart", "/s/zeta-home/cart"],
  ])("%s%s", async (host, path, to) => {
    const res = await proxy(request(host, path));
    expect(rewrittenPath(res)).toBe(to);
    expect(hostRouted(res)).toBe(true);
  });

  it("an unknown store label is also served at the root (its not-found page links stay on that address)", async () => {
    const res = await proxy(request("ghost-zqkod2.lvh.me:3000", "/products"));
    expect(rewrittenPath(res)).toBe("/s/ghost-zqkod2/products");
    expect(hostRouted(res)).toBe(true);
  });

  it("the store's app paths (/login, /dashboard) are not storefront pages and get no routing header", async () => {
    const res = await proxy(request("urban-zqkod2.lvh.me:3000", "/login"));
    expect(rewrittenPath(res)).toBeNull();
    expect(forwarded(res)).not.toContain(HEADER);
  });
});

describe("verified custom domains are marked as host-routed", () => {
  it.each([
    ["www.electronics.com", "/collections/sale", "/s/urban/collections/sale"],
    ["shop.zeta.example", "/", "/s/zeta-home"],
  ])("%s%s", async (host, path, to) => {
    const res = await proxy(request(host, path));
    expect(rewrittenPath(res)).toBe(to);
    expect(hostRouted(res)).toBe(true);
  });

  it("an unknown domain serves nothing and marks nothing", async () => {
    const res = await proxy(request("unverified.example.org", "/products"));
    expect(res.status).toBe(404);
    expect(forwarded(res)).not.toContain(HEADER);
  });
});

describe("the shared /s/{slug} address is never host-routed", () => {
  it.each(["prj-motors", "urban", "zeta-home"])("/s/%s/products on the platform host", async (slug) => {
    const res = await proxy(request("lvh.me:3000", `/s/${slug}/products`));
    expect(rewrittenPath(res)).toBeNull(); // served as it is
    expect(forwardedValue(res, HEADER)).toBeNull();
    expect(forwarded(res)).not.toContain(HEADER);
  });

  it("also without any root domain (a single-host deployment such as a *.vercel.app address)", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
    const res = await proxy(request("store-forge-rouge.vercel.app", "/s/prj-motors/cart"));
    expect(rewrittenPath(res)).toBeNull();
    expect(forwarded(res)).not.toContain(HEADER);
  });
});

describe("a browser cannot set the routing header", () => {
  it.each(["1", "0", "true"])("a forged %j is stripped on the shared address", async (value) => {
    const req = request("lvh.me:3000", "/s/urban/products", { [HEADER]: value });
    const res = await proxy(req);
    expect(req.headers.get(HEADER)).toBeNull();
    // The forwarded set is the full set the page sees: the forged header is not in it.
    expect(forwarded(res)).not.toContain(HEADER);
    expect(forwardedValue(res, HEADER)).toBeNull();
  });

  it("a forged value on a store host is replaced by the proxy's own", async () => {
    const res = await proxy(request("urban-zqkod2.lvh.me:3000", "/products", { [HEADER]: "0" }));
    expect(forwardedValue(res, HEADER)).toBe("1");
  });

  it("a forged store header is no longer forwarded on rewritten storefront requests either", async () => {
    const res = await proxy(request("urban-zqkod2.lvh.me:3000", "/products", { "x-sf-store": "victim-shop" }));
    expect(forwarded(res)).not.toContain("x-sf-store");
    expect(forwardedValue(res, "x-sf-store")).toBeNull();
  });

  it("other request headers still reach the page", async () => {
    const res = await proxy(request("urban-zqkod2.lvh.me:3000", "/products", { "accept-language": "en-IN" }));
    expect(forwarded(res)).toContain("accept-language");
    expect(forwardedValue(res, "accept-language")).toBe("en-IN");
  });
});
