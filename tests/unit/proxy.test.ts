import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updateSession } from "@/lib/supabase/middleware";
import { proxy } from "@/proxy";
import { clearStoreHostCache } from "@/lib/tenant/resolve-host";

// Signed in = a session cookie whose access token is still valid (the API sets it; the proxy decides without a network call).
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = () => Math.floor(Date.now() / 1000) + 3600;
const SESSION = `sb-example-auth-token=base64-${b64({ access_token: `h.${b64({ exp: exp(), sub: "u1" })}.s`, refresh_token: "RT", expires_at: exp() })}`;
let cookie: string | undefined;
const req = (path: string) => new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} });
const signedIn = () => void (cookie = SESSION);
const signedOut = () => void (cookie = undefined);
const location = (res: Response) => res.headers.get("location");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "a".repeat(30));
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  cookie = undefined;
});

describe("proxy route protection (unauthenticated)", () => {
  it.each(["/dashboard", "/dashboard/anything", "/admin", "/admin/organizations/new", "/no-workspace"])("redirects %s to /login with next=", async (path) => {
    signedOut();
    const res = await updateSession(req(path));
    expect(res.status).toBe(307);
    expect(location(res)).toContain("/login?next=");
    expect(decodeURIComponent(location(res)!)).toContain(path);
  });

  it.each(["/", "/login"])("allows public page %s", async (path) => {
    signedOut();
    const res = await updateSession(req(path));
    expect(res.status).toBe(200);
    expect(location(res)).toBeNull();
  });
});

describe("proxy route protection (authenticated)", () => {
  it.each(["/login"])("redirects %s to /dashboard", async (path) => {
    signedIn();
    const res = await updateSession(req(path));
    expect(location(res)).toContain("/dashboard");
  });

  it.each(["/dashboard", "/admin", "/no-workspace"])("lets signed-in users reach %s", async (path) => {
    signedIn();
    const res = await updateSession(req(path));
    expect(res.status).toBe(200);
  });
});

/** What the API knows: store slug -> tenant public id. A stored address (stores.subdomain) is `${slug}-${publicId}`. */
const STORES: Record<string, string> = { urban: "zqkod2", "urban-nest": "abc123", "mart-com": "mk9x2t", "acme-store": "k9m2x1", acme: "store" };

describe("tenant subdomains (proxy)", () => {
  const withHost = (host: string, path = "/") => new NextRequest(`http://${host}${path}`, { headers: { host } });
  const found = (data: object) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
  const missing = () => new Response(JSON.stringify({ success: false }), { status: 404 });
  const api = vi.fn(async (url: string) => {
    if (url.includes("/public/hosts/")) {
      const label = decodeURIComponent(url.split("/public/hosts/")[1]);
      const slug = Object.keys(STORES).find((s) => `${s}-${STORES[s]}` === label);
      return slug ? found({ slug, publicId: STORES[slug] }) : missing();
    }
    const slug = decodeURIComponent(url.split("/public/storefronts/")[1]);
    return STORES[slug] ? found({ slug, publicId: STORES[slug] }) : missing();
  });
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    vi.stubEnv("API_BASE_URL", "http://api.test/api/v1");
    vi.stubEnv("AUTH_BFF_SECRET", "s".repeat(40));
    api.mockClear();
    clearStoreHostCache();
    vi.stubGlobal("fetch", api);
  });
  afterEach(() => vi.unstubAllGlobals());
  const rewrite = (res: Response) => res.headers.get("x-middleware-rewrite");
  const rewrittenPath = (res: Response) => new URL(rewrite(res)!).pathname;

  it("rewrites <store>-<publicId>.<root> to that store's public storefront without touching the session", async () => {
    expect(rewrittenPath(await proxy(withHost("urban-zqkod2.lvh.me:3000")))).toBe("/s/urban");
  });

  it("resolves several tenants independently, by slug AND public id", async () => {
    expect(rewrittenPath(await proxy(withHost("urban-nest-abc123.lvh.me:3000", "/products/mug")))).toBe("/s/urban-nest/products/mug");
    expect(rewrittenPath(await proxy(withHost("mart-com-mk9x2t.lvh.me:3000", "/collections/all")))).toBe("/s/mart-com/collections/all");
    expect(rewrittenPath(await proxy(withHost("urban-zqkod2.lvh.me:3000", "/about")))).toBe("/s/urban/about");
  });

  it("a wrong, missing or another store's public id opens nothing (storefront not-found, never another store)", async () => {
    for (const host of ["urban-wrong12.lvh.me:3000", "urban-mk9x2t.lvh.me:3000", "urban-nest-zqkod2.lvh.me:3000", "ghost-zqkod2.lvh.me:3000"]) {
      const path = rewrittenPath(await proxy(withHost(host)));
      expect(path, host).toBe(`/s/${host.split(".")[0]}`); // the label itself: no store has that slug, so the page 404s
    }
  });

  it("keeps the older <store>.<root> address working, including slugs that end like a public id", async () => {
    expect(rewrittenPath(await proxy(withHost("urban.lvh.me:3000")))).toBe("/s/urban");
    // "acme-store" can be read as store "acme" + public id "store", and acme's public id IS "store" here: the new format wins...
    expect(rewrittenPath(await proxy(withHost("acme-store.lvh.me:3000")))).toBe("/s/acme");
    // ...while a label that is not confirmed as slug + id falls back to the whole label as the slug.
    expect(rewrittenPath(await proxy(withHost("urban-nest.lvh.me:3000")))).toBe("/s/urban-nest");
  });

  it("answers 503 (not a fake 404) when the API cannot be reached", async () => {
    api.mockRejectedValueOnce(new Error("down"));
    expect((await proxy(withHost("urban-zqkod2.lvh.me:3000"))).status).toBe(503);
    clearStoreHostCache();
    api.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    expect((await proxy(withHost("urban-zqkod2.lvh.me:3000"))).status).toBe(503);
  });

  it("asks the API once per store while the answer is cached", async () => {
    await proxy(withHost("urban-zqkod2.lvh.me:3000"));
    await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products"));
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("serves only /login, /dashboard and /no-workspace as the app on a store host; /admin is storefront-only (404)", async () => {
    signedOut();
    expect((await proxy(withHost("urban-zqkod2.lvh.me:3000", "/admin"))).headers.get("x-middleware-rewrite")).toContain("/s/urban/admin");
    expect((await proxy(withHost("urban-zqkod2.lvh.me:3000", "/admin/organizations"))).headers.get("x-middleware-rewrite")).toContain("/s/urban/admin/organizations");
    expect((await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products"))).headers.get("x-middleware-rewrite")).toContain("/s/urban/products");
  });

  it("lets /login through on a store host (no rewrite) and tells the server which store it is", async () => {
    signedOut();
    const req = withHost("mart-com-mk9x2t.lvh.me:3000", "/login");
    const res = await proxy(req);
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(req.headers.get("x-sf-store")).toBe("mart-com"); // the store's slug, not the host label

    const wrong = withHost("mart-com-aaaaaa.lvh.me:3000", "/login");
    expect(rewrittenPath(await proxy(wrong))).toBe("/s/mart-com-aaaaaa/login"); // not a sign-in page for any store
    expect(wrong.headers.get("x-sf-store")).toBeNull();
  });

  it("protects /dashboard on a store host: signed-out visitors go to that host's /login", async () => {
    signedOut();
    const res = await proxy(withHost("mart-com-mk9x2t.lvh.me:3000", "/dashboard/products"));
    expect(new URL(location(res)!).host).toBe("mart-com-mk9x2t.lvh.me:3000");
    expect(location(res)).toContain("/login?next=");
  });

  it("a client-supplied store header is always discarded", async () => {
    signedOut();
    const spoof = new NextRequest("http://lvh.me:3000/login", { headers: { host: "lvh.me:3000", "x-sf-store": "victim-shop" } });
    await proxy(spoof);
    expect(spoof.headers.get("x-sf-store")).toBeNull();
    const spoof2 = new NextRequest("http://www.lvh.me:3000/dashboard", { headers: { host: "www.lvh.me:3000", "x-sf-store": "victim-shop" } });
    await proxy(spoof2);
    expect(spoof2.headers.get("x-sf-store")).toBeNull();
    const spoof3 = new NextRequest("http://urban-zqkod2.lvh.me:3000/login", { headers: { host: "urban-zqkod2.lvh.me:3000", "x-sf-store": "victim-shop" } });
    await proxy(spoof3);
    expect(spoof3.headers.get("x-sf-store")).toBe("urban");
  });

  it("leaves the main domain and reserved subdomains to normal session handling", async () => {
    signedOut();
    for (const host of ["lvh.me:3000", "www.lvh.me:3000", "admin.lvh.me:3000"]) {
      const res = await proxy(withHost(host, "/dashboard"));
      expect(location(res), host).toContain("/login");
    }
  });
});

describe("credentials never stay in the URL", () => {
  it.each(["http://localhost:3000", "http://mart-com.lvh.me:3000"])("%s/login?email=..&password=.. is redirected to a clean /login", async (origin) => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    signedOut();
    const host = new URL(origin).host;
    const res = await proxy(new NextRequest(`${origin}/login?email=a%40b.co&password=secret123&next=%2Fdashboard%2Fproducts`, { headers: { host } }));
    expect(res.status).toBe(303);
    const to = new URL(location(res)!);
    expect(to.host).toBe(host);
    expect(to.pathname).toBe("/login");
    expect(to.search).toBe("?next=%2Fdashboard%2Fproducts");
    expect(location(res)).not.toMatch(/secret123|password|email/);
  });
});

describe("custom domains (proxy)", () => {
  const withHost = (host: string, path = "/", method = "GET") => new NextRequest(`http://${host}${path}`, { method, headers: { host } });
  const found = (data: object) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
  const missing = () => new Response(JSON.stringify({ success: false }), { status: 404 });
  // domain -> the store it was verified for; redirect = the primary domain the generated address should send visitors to (only when the API reports one)
  const DOMAINS: Record<string, string> = { "www.electronics.com": "urban", "electronics.com": "urban", "shop.mart.example": "mart-com" };
  let redirectDomain: string | null = null;
  const api = vi.fn(async (url: string) => {
    if (url.includes("/public/domains/")) {
      const domain = decodeURIComponent(url.split("/public/domains/")[1]);
      const slug = DOMAINS[domain];
      return slug ? found({ slug, publicId: STORES[slug] }) : missing();
    }
    if (url.includes("/public/hosts/")) {
      const label = decodeURIComponent(url.split("/public/hosts/")[1]);
      const slug = Object.keys(STORES).find((s) => `${s}-${STORES[s]}` === label);
      return slug ? found({ slug, publicId: STORES[slug], redirectDomain }) : missing();
    }
    return missing();
  });
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://lvh.me:3000");
    vi.stubEnv("API_BASE_URL", "http://api.test/api/v1");
    redirectDomain = null;
    api.mockClear();
    clearStoreHostCache();
    vi.stubGlobal("fetch", api);
  });
  afterEach(() => vi.unstubAllGlobals());
  const rewrittenPath = (res: Response) => new URL(res.headers.get("x-middleware-rewrite")!).pathname;

  it("serves a custom domain from the SAME store as its generated address", async () => {
    const custom = rewrittenPath(await proxy(withHost("www.electronics.com", "/products/mug")));
    const generated = rewrittenPath(await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products/mug")));
    expect(custom).toBe("/s/urban/products/mug");
    expect(custom).toBe(generated);
    expect(rewrittenPath(await proxy(withHost("electronics.com")))).toBe("/s/urban");
    expect(rewrittenPath(await proxy(withHost("SHOP.Mart.Example:443", "/")))).toBe("/s/mart-com");
  });

  it("serves nothing for a domain the API does not know (unverified, removed, archived) and never falls back to another store", async () => {
    for (const host of ["unverified.example.org", "evil.www.electronics.com", "electronics.com.evil.test"]) {
      const res = await proxy(withHost(host));
      expect(res.status, host).toBe(404);
      expect(res.headers.get("x-middleware-rewrite"), host).toBeNull();
    }
  });

  it("answers 503, not 404, when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    expect((await proxy(withHost("www.electronics.com"))).status).toBe(503);
  });

  it("serves sign-in and the dashboard on the custom domain itself, as the store the verified domain names", async () => {
    for (const path of ["/login", "/dashboard", "/dashboard/products"]) {
      const req = new NextRequest(`http://www.electronics.com${path}`, { headers: { host: "www.electronics.com" } });
      const res = await proxy(req);
      expect(res.status, path).not.toBe(308);
      expect(res.headers.get("x-middleware-rewrite"), path).toBeNull();
      if (path === "/login") expect(res.headers.get("location")).toBeNull();
      else expect(new URL(res.headers.get("location")!).host).toBe("www.electronics.com"); // signed out: to /login on the same host
      expect(res.headers.get("x-middleware-request-x-sf-store") ?? req.headers.get("x-sf-store")).toBe("urban");
    }
  });

  it("answers the routing probe without asking the API who owns the domain", async () => {
    const res = await proxy(withHost("brand-new-domain.example.com", "/.well-known/storeforge-domain"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(api).not.toHaveBeenCalled();
  });

  it("treats the platform's own hosts as the platform, never as a customer domain", async () => {
    signedOut();
    for (const host of ["lvh.me:3000", "www.lvh.me:3000", "preview-abc.vercel.app", "localhost:3000", "127.0.0.1:3000"]) {
      const res = await proxy(withHost(host, "/dashboard"));
      expect(location(res), host).toContain("/login");
    }
    expect(api).not.toHaveBeenCalled();
  });

  it("does nothing special without a root domain: a single-host deployment has no customer domains", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
    signedOut();
    const res = await proxy(withHost("www.electronics.com", "/dashboard"));
    expect(location(res)).toContain("/login");
    expect(api).not.toHaveBeenCalled();
  });

  it("cannot be tricked into a store by a forged store header", async () => {
    const req = new NextRequest("http://www.electronics.com/products", { headers: { host: "www.electronics.com", "x-sf-store": "mart-com" } });
    const res = await proxy(req);
    expect(rewrittenPath(res)).toBe("/s/urban/products");
  });

  describe("redirecting the generated address to the primary custom domain", () => {
    it("redirects reads when the API reports a live primary domain", async () => {
      redirectDomain = "www.electronics.com";
      const res = await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products/mug?x=1"));
      expect(res.status).toBe(308);
      expect(location(res)).toBe("https://www.electronics.com/products/mug?x=1");
    });

    it("does not redirect when nothing is reported, so the generated address keeps working as the fallback", async () => {
      redirectDomain = null;
      expect(rewrittenPath(await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products")))).toBe("/s/urban/products");
    });

    it("never redirects writes, the dashboard, sign-in or the probe", async () => {
      redirectDomain = "www.electronics.com";
      expect((await proxy(withHost("urban-zqkod2.lvh.me:3000", "/cart", "POST"))).status).not.toBe(308);
      signedOut();
      for (const path of ["/login", "/dashboard"]) {
        const res = await proxy(withHost("urban-zqkod2.lvh.me:3000", path));
        expect(location(res) ?? "", path).not.toContain("electronics.com");
      }
      expect((await proxy(withHost("urban-zqkod2.lvh.me:3000", "/.well-known/storeforge-domain"))).status).not.toBe(308);
    });

    it("ignores a redirect target that is not a plain domain name (no open redirect)", async () => {
      redirectDomain = "evil.test/phish?";
      expect(rewrittenPath(await proxy(withHost("urban-zqkod2.lvh.me:3000", "/products")))).toBe("/s/urban/products");
    });
  });
});

describe("custom domains without a root domain (CUSTOM_DOMAINS)", () => {
  const withHost = (host: string, path = "/", method = "GET", headers: Record<string, string> = {}) =>
    new NextRequest(`http://${host}${path}`, { method, headers: { host, ...headers } });
  const found = (data: object) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
  const missing = () => new Response(JSON.stringify({ success: false }), { status: 404 });
  const PLATFORM = "store-forge-rouge.vercel.app";
  // domain -> store. The API answers only for VERIFIED domains of ACTIVE stores, so an unverified or inactive one is simply absent.
  const DOMAINS: Record<string, string> = { "myspares.in": "prj-motors", "www.myspares.in": "prj-motors", "shop.zeta.example": "zeta-home" };
  const IDS: Record<string, string> = { "prj-motors": "6mehjr", "zeta-home": "q1w2e3", urban: "zqkod2" };
  const api = vi.fn(async (url: string) => {
    if (url.includes("/public/domains/")) {
      const slug = DOMAINS[decodeURIComponent(url.split("/public/domains/")[1])];
      return slug ? found({ slug, publicId: IDS[slug] }) : missing();
    }
    return missing();
  });
  const rewrittenPath = (res: Response) => {
    const to = res.headers.get("x-middleware-rewrite");
    return to ? new URL(to).pathname : null;
  };
  const rewrittenSearch = (res: Response) => new URL(res.headers.get("x-middleware-rewrite")!).search;
  const forwarded = (res: Response) => (res.headers.get("x-middleware-override-headers") ?? "").split(",").map((h) => h.trim());
  const hostRouted = (res: Response) => forwarded(res).includes("x-sf-host-routed") && res.headers.get("x-middleware-request-x-sf-host-routed") === "1";
  const apiCalls = () => api.mock.calls.map(([url]) => String(url));

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", `https://${PLATFORM}`);
    vi.stubEnv("CUSTOM_DOMAINS", "enabled");
    vi.stubEnv("API_BASE_URL", "http://api.test/api/v1");
    vi.stubEnv("AUTH_BFF_SECRET", "s".repeat(40));
    signedOut();
    api.mockClear();
    clearStoreHostCache();
    vi.stubGlobal("fetch", api);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs(); // ROOT_DOMAIN "" and CUSTOM_DOMAINS "enabled" must not reach any block that is added after this one
  });

  describe("with the switch on", () => {
    it.each([
      ["/", "/s/prj-motors"],
      ["/products", "/s/prj-motors/products"],
      ["/products/brake-pad", "/s/prj-motors/products/brake-pad"],
      ["/collections/engine/parts", "/s/prj-motors/collections/engine/parts"],
      ["/categories/oil", "/s/prj-motors/categories/oil"],
      ["/contact", "/s/prj-motors/contact"],
      ["/cart", "/s/prj-motors/cart"],
      ["/account/login", "/s/prj-motors/account/login"],
    ])("serves PRJ Motors for myspares.in%s at %s, so the address stays myspares.in", async (path, expected) => {
      const res = await proxy(withHost("myspares.in", path));
      expect(rewrittenPath(res)).toBe(expected);
      expect(res.headers.get("location")).toBeNull();
      expect(hostRouted(res)).toBe(true); // links are written at the root of myspares.in, with no /s/prj-motors
    });

    it("keeps the query string", async () => {
      const res = await proxy(withHost("myspares.in", "/products?page=2&sort=price"));
      expect(rewrittenPath(res)).toBe("/s/prj-motors/products");
      expect(rewrittenSearch(res)).toBe("?page=2&sort=price");
    });

    it("resolves several tenants to their own domains, and www to the same store as the bare domain", async () => {
      expect(rewrittenPath(await proxy(withHost("shop.zeta.example", "/products")))).toBe("/s/zeta-home/products");
      expect(rewrittenPath(await proxy(withHost("www.myspares.in", "/products")))).toBe("/s/prj-motors/products");
      expect(rewrittenPath(await proxy(withHost("myspares.in", "/products")))).toBe("/s/prj-motors/products");
    });

    it("asks the API for exactly the requested domain, lower-cased and without a port", async () => {
      await proxy(withHost("MYSPARES.IN:443", "/"));
      expect(apiCalls()).toEqual(["http://api.test/api/v1/public/domains/myspares.in"]);
    });

    it.each(["unverified.example", "inactive-store.example", "never-added.example", "myspares.in.evil.test", "evilmyspares.in"])(
      "serves nothing for %s (the API does not report it) and never another store",
      async (host) => {
        for (const path of ["/", "/products", "/dashboard", "/login"]) {
          const res = await proxy(withHost(host, path));
          expect(res.status, `${host}${path}`).toBe(404);
          expect(rewrittenPath(res)).toBeNull();
          expect(res.headers.get("location")).toBeNull();
        }
      },
    );

    it("answers 503, not 404, when the API cannot be reached or fails", async () => {
      api.mockRejectedValueOnce(new Error("network down"));
      const down = await proxy(withHost("myspares.in", "/products"));
      expect(down.status).toBe(503);
      expect(down.headers.get("retry-after")).toBe("10");
      clearStoreHostCache();
      api.mockResolvedValueOnce(new Response("oops", { status: 500 }));
      expect((await proxy(withHost("myspares.in", "/products"))).status).toBe(503);
      expect(rewrittenPath(await proxy(withHost("myspares.in", "/products")))).toBe("/s/prj-motors/products"); // an outage is not remembered
    });

    it.each(["/login", "/dashboard", "/dashboard/products", "/no-workspace"])(
      "serves %s on myspares.in itself: no redirect, no rewrite, and the store header names the verified store",
      async (path) => {
        const req = withHost("myspares.in", path, "GET", path === "/login" ? {} : { cookie: SESSION });
        const res = await proxy(req);
        expect(res.status).toBe(200);
        expect(res.headers.get("location")).toBeNull();
        expect(rewrittenPath(res)).toBeNull();
        expect(req.headers.get("x-sf-store")).toBe("prj-motors");
        expect(res.headers.get("x-middleware-request-x-sf-store")).toBe("prj-motors"); // what the page and the server actions receive
        expect(hostRouted(res)).toBe(false); // the dashboard's links are at the root of the address, so there is no storefront marker
        expect(apiCalls()).toEqual(["http://api.test/api/v1/public/domains/myspares.in"]); // only the domain lookup, nothing from the platform
      },
    );

    it.each(["POST", "PUT", "PATCH", "DELETE", "HEAD"])("serves a %s to an app path in place too (server actions are POSTs), with the store header", async (method) => {
      for (const path of ["/login", "/dashboard/products", "/no-workspace"]) {
        const req = withHost("myspares.in", `${path}?x=1`, method, path === "/login" ? {} : { cookie: SESSION }); // a signed-in /login is sent on to the dashboard, below
        const res = await proxy(req);
        expect(res.headers.get("location"), `${method} ${path}`).toBeNull();
        expect(rewrittenPath(res), `${method} ${path}`).toBeNull();
        expect(res.headers.get("x-middleware-request-x-sf-store"), `${method} ${path}`).toBe("prj-motors");
      }
    });

    it("resolves two custom domains to their own stores, with no domain written in the code", async () => {
      for (const [host, slug] of [["myspares.in", "prj-motors"], ["www.myspares.in", "prj-motors"], ["shop.zeta.example", "zeta-home"]] as const) {
        const req = withHost(host, "/dashboard", "GET", { cookie: SESSION });
        const res = await proxy(req);
        expect(res.status, host).toBe(200);
        expect(req.headers.get("x-sf-store"), host).toBe(slug);
      }
    });

    it("sets the store header only from the verified-domain lookup: a forged header is replaced, never trusted", async () => {
      const req = withHost("myspares.in", "/dashboard", "GET", { cookie: SESSION, "x-sf-store": "zeta-home", "x-sf-host-routed": "1" });
      const res = await proxy(req);
      expect(req.headers.get("x-sf-store")).toBe("prj-motors");
      expect(res.headers.get("x-middleware-request-x-sf-store")).toBe("prj-motors");
      expect(req.headers.get("x-sf-host-routed")).toBeNull();
      expect(res.headers.get("x-middleware-request-x-sf-host-routed")).toBeNull();
    });

    it("never lets a forged store header through on a domain that is not connected", async () => {
      const req = withHost("evilmyspares.in", "/dashboard", "GET", { cookie: SESSION, "x-sf-store": "prj-motors" });
      const res = await proxy(req);
      expect(res.status).toBe(404);
      expect(res.headers.get("x-middleware-request-x-sf-store")).toBeNull();
    });

    it("answers 503 for an app path when the domain cannot be resolved, and passes nothing through", async () => {
      api.mockRejectedValueOnce(new Error("network down"));
      const res = await proxy(withHost("myspares.in", "/dashboard", "GET", { cookie: SESSION }));
      expect(res.status).toBe(503);
      expect(res.headers.get("x-middleware-request-x-sf-store")).toBeNull();
    });

    it.each(["/auth/open-store", "/auth/handoff"])("does not serve %s on a custom domain: it is a main-site hop, so it falls through to the storefront", async (path) => {
      const req = withHost("myspares.in", path);
      const res = await proxy(req);
      expect(rewrittenPath(res)).toBe(`/s/prj-motors${path}`);
      expect(req.headers.get("x-sf-store")).toBeNull();
    });

    it("never treats the app URL's own host (with a port or a path) as a customer domain", async () => {
      vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.org:8443/base");
      signedOut();
      const res = await proxy(withHost("app.example.org:8443", "/dashboard"));
      expect(res.headers.get("location")).toContain("/login");
      expect(rewrittenPath(res)).toBeNull();
      expect(api).not.toHaveBeenCalled();
    });

    it("keeps the query string and the custom hostname when a signed-out visitor is sent to sign in", async () => {
      const res = await proxy(withHost("myspares.in", "/dashboard/orders?page=2"));
      const to = new URL(res.headers.get("location")!);
      expect(to.host).toBe("myspares.in");
      expect(to.pathname).toBe("/login");
      expect(to.searchParams.get("next")).toBe("/dashboard/orders?page=2");
    });

    it("keeps a signed-in visitor on the custom domain: /login goes on to /dashboard there", async () => {
      const to = new URL((await proxy(withHost("myspares.in", "/login", "GET", { cookie: SESSION }))).headers.get("location")!);
      expect(to.host).toBe("myspares.in");
      expect(to.pathname).toBe("/dashboard");
    });

    it("cannot be sent to another host by a crafted path: every path ends at exactly one known place", async () => {
      // [request path, served as an app path of this domain | rewritten into the store at this path]
      const cases: [string, true | string][] = [
        ["//evil.test/dashboard", "/s/prj-motors//evil.test/dashboard"], // not an app path: stays inside the store
        ["/login/../../evil.test", "/s/prj-motors/evil.test"], // normalised away by the URL parser before the proxy sees it
        ["/login/%2e%2e/%2e%2e/evil.test", "/s/prj-motors/evil.test"],
        ["/dashboard@evil.test", "/s/prj-motors/dashboard@evil.test"],
        ["/dashboard//evil.test", true], // an app path: still this domain
        ["/dashboard\\evil.test", true], // a backslash is a slash in an http path
        ["/login//evil.test/", true],
      ];
      for (const [path, expected] of cases) {
        const req = withHost("myspares.in", path);
        const res = await proxy(req);
        const to = res.headers.get("location");
        if (to) expect(new URL(to).host, path).toBe("myspares.in"); // never another host
        if (expected === true) {
          expect(rewrittenPath(res), path).toBeNull();
          expect(req.headers.get("x-sf-store"), path).toBe("prj-motors");
        } else {
          expect(res.status, path).toBe(200);
          expect(to, path).toBeNull();
          expect(rewrittenPath(res), path).toBe(expected);
          expect(req.headers.get("x-sf-store"), path).toBeNull();
        }
      }
    });

    it("does not depend on NEXT_PUBLIC_APP_URL any more: app paths are served even when it is missing or not http(s)", async () => {
      for (const url of ["", "not a url", "ftp://store-forge-rouge.vercel.app", "javascript:alert(1)"]) {
        vi.stubEnv("NEXT_PUBLIC_APP_URL", url);
        const req = withHost("myspares.in", "/dashboard", "GET", { cookie: SESSION });
        const res = await proxy(req);
        expect(res.status, url).toBe(200);
        expect(res.headers.get("location"), url).toBeNull();
        expect(rewrittenPath(res), url).toBeNull();
        expect(req.headers.get("x-sf-store"), url).toBe("prj-motors");
      }
    });

    it("keeps /admin, /signup and /onboarding as on a store host: storefront pages, never the platform's", async () => {
      for (const path of ["/admin", "/signup", "/onboarding"]) {
        const res = await proxy(withHost("myspares.in", path));
        expect(rewrittenPath(res), path).toBe(`/s/prj-motors${path}`);
        expect(res.headers.get("x-middleware-next"), path).toBeNull(); // not passed to the platform page
      }
    });

    it("answers the routing probe without asking the API who owns the domain", async () => {
      const res = await proxy(withHost("brand-new-domain.example.com", "/.well-known/storeforge-domain"));
      expect(res.status).toBe(200);
      expect(rewrittenPath(res)).toBeNull();
      expect(api).not.toHaveBeenCalled();
    });

    it("cannot be tricked by forged routing headers", async () => {
      const res = await proxy(withHost("myspares.in", "/products", "GET", { "x-sf-store": "zeta-home", "x-sf-host-routed": "0" }));
      expect(rewrittenPath(res)).toBe("/s/prj-motors/products");
      expect(res.headers.get("x-middleware-request-x-sf-store")).toBeNull();
      expect(res.headers.get("x-middleware-request-x-sf-host-routed")).toBe("1");
      // a forged "host-routed" marker on the platform is dropped, not honoured
      const platform = await proxy(withHost(PLATFORM, "/s/prj-motors/products", "GET", { "x-sf-host-routed": "1" }));
      expect(platform.headers.get("x-middleware-request-x-sf-host-routed")).toBeNull();
    });

    it.each([PLATFORM, "store-forge-git-feat-x-team.vercel.app", "store-forge-abc123-team.vercel.app", "localhost:3000", "127.0.0.1:3000", "lvh.me:3000", "urban-zqkod2.lvh.me:3000"])(
      "treats %s as the platform: no lookup, normal session handling",
      async (host) => {
        const dashboard = await proxy(withHost(host, "/dashboard"));
        expect(dashboard.headers.get("location")).toContain("/login");
        expect(rewrittenPath(dashboard)).toBeNull();
        const storefront = await proxy(withHost(host, "/s/prj-motors/products"));
        expect(rewrittenPath(storefront)).toBeNull();
        expect(storefront.status).toBe(200);
        expect(hostRouted(storefront)).toBe(false);
        expect(api).not.toHaveBeenCalled();
      },
    );

    it("keeps the platform's own sign-in redirect and session handling on its own host", async () => {
      // A signed-in visitor on the platform host is sent from /login to the dashboard, as before.
      expect((await proxy(withHost(PLATFORM, "/login", "GET", { cookie: SESSION }))).headers.get("location")).toContain("/dashboard");
      expect(api).not.toHaveBeenCalled();
    });

    it("applies the same rules in a Vercel preview where the app URL is a different *.vercel.app host", async () => {
      vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://store-forge-git-feat-x-team.vercel.app");
      expect(rewrittenPath(await proxy(withHost("myspares.in", "/products")))).toBe("/s/prj-motors/products");
      expect((await proxy(withHost(PLATFORM, "/dashboard"))).headers.get("location")).toContain("/login");
      const dash = await proxy(withHost("myspares.in", "/dashboard"));
      expect(new URL(dash.headers.get("location")!).host).toBe("myspares.in"); // the sign-in redirect stays on the custom domain, not the preview host
    });
  });

  describe("with the switch off", () => {
    it.each([undefined, "", "true", "1", "disabled"])("CUSTOM_DOMAINS=%j: myspares.in is not a customer domain (platform behaviour, no lookup)", async (value) => {
      vi.stubEnv("CUSTOM_DOMAINS", value as string);
      const home = await proxy(withHost("myspares.in", "/products"));
      expect(rewrittenPath(home)).toBeNull();
      expect(hostRouted(home)).toBe(false);
      expect((await proxy(withHost("myspares.in", "/dashboard"))).headers.get("location")).toContain("/login");
      expect(api).not.toHaveBeenCalled();
    });
  });

  describe("with a root domain configured", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
      vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://lvh.me:3000");
    });
    it.each(["enabled", ""])("CUSTOM_DOMAINS=%j: sign-in and the dashboard are served on the custom domain too, never sent to the generated address", async (value) => {
      vi.stubEnv("CUSTOM_DOMAINS", value);
      for (const path of ["/login", "/dashboard/products?x=1"]) {
        const req = withHost("myspares.in", path, "GET", { cookie: SESSION });
        const res = await proxy(req);
        const to = res.headers.get("location");
        if (path === "/login") expect(new URL(to!).host + new URL(to!).pathname).toBe("myspares.in/dashboard"); // a signed-in visitor goes on to the dashboard, on this domain
        else expect(to, path).toBeNull();
        expect(rewrittenPath(res), path).toBeNull();
        if (path !== "/login") expect(req.headers.get("x-sf-store")).toBe("prj-motors");
      }
      expect(rewrittenPath(await proxy(withHost("myspares.in", "/products")))).toBe("/s/prj-motors/products");
    });

    it("never answers an app path with a redirect to the generated address, for any method", async () => {
      vi.stubEnv("CUSTOM_DOMAINS", "enabled");
      for (const method of ["GET", "POST", "HEAD"]) {
        const req = withHost("myspares.in", "/login?next=%2Fdashboard", method);
        const res = await proxy(req);
        expect(res.status, method).toBe(200);
        expect(res.headers.get("location"), method).toBeNull();
        expect(req.headers.get("x-sf-store"), method).toBe("prj-motors");
      }
    });
  });
});
