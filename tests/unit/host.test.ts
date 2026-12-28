import { describe, expect, it } from "vitest";
import { isCustomDomainAppPath, isSubdomainAppPath, splitStoreLabel, storeSlugFromHost, storefrontHost, storefrontUrl } from "@/lib/tenant/host";

describe("storeSlugFromHost", () => {
  it.each([
    ["urban.lvh.me:3000", "lvh.me:3000", "urban"],
    ["URBAN.LVH.ME:3000", "lvh.me:3000", "urban"],
    ["urban-nest.store-forge.com", "store-forge.com", "urban-nest"],
    ["urban.localhost:3000", "localhost:3000", "urban"],
  ])("%s under %s -> %s", (host, root, slug) => {
    expect(storeSlugFromHost(host, root)).toBe(slug);
  });

  it.each([
    ["lvh.me:3000", "lvh.me:3000"], // the root itself is the main app
    ["localhost:3000", "lvh.me:3000"],
    ["www.store-forge.com", "store-forge.com"], // reserved
    ["admin.store-forge.com", "store-forge.com"],
    ["app.lvh.me:3000", "lvh.me:3000"],
    ["a.b.store-forge.com", "store-forge.com"], // only one label
    ["urban.lvh.me:4000", "lvh.me:3000"], // wrong port
    ["evilstore-forge.com", "store-forge.com"], // suffix without the dot
    ["urban.store-forge.com.evil.com", "store-forge.com"],
    ["-bad-.store-forge.com", "store-forge.com"],
    ["ur--ban.store-forge.com", "store-forge.com"],
    ["x.store-forge.com", "store-forge.com"], // too short
    ["urban.store-forge.com", ""], // routing disabled
    ["urban.store-forge.com", undefined],
    [null, "store-forge.com"],
  ])("ignores %s under %s", (host, root) => {
    expect(storeSlugFromHost(host as string | null, root as string | undefined)).toBeNull();
  });
});

describe("storefrontUrl", () => {
  it("uses http for local roots and https otherwise", () => {
    expect(storefrontUrl("urban", "lvh.me:3000")).toBe("http://urban.lvh.me:3000");
    expect(storefrontUrl("urban", "localhost:3000")).toBe("http://urban.localhost:3000");
    expect(storefrontUrl("urban", "store-forge.com")).toBe("https://urban.store-forge.com");
    expect(storefrontUrl("urban", "")).toBeNull();
    expect(storefrontUrl("urban", undefined)).toBeNull();
  });
});

describe("storefront addresses with a public id", () => {
  it("builds {slug}-{publicId} hosts and URLs", () => {
    expect(storefrontUrl("urban-nest", "lvh.me:3000", "zqkod2")).toBe("http://urban-nest-zqkod2.lvh.me:3000");
    expect(storefrontUrl("urban-nest", "store-forge.com", "zqkod2")).toBe("https://urban-nest-zqkod2.store-forge.com");
    expect(storefrontHost("urban-nest", "lvh.me:3000", "zqkod2")).toBe("urban-nest-zqkod2.lvh.me:3000");
  });

  it("falls back to the bare slug (older address) without a usable public id", () => {
    expect(storefrontUrl("urban", "lvh.me:3000")).toBe("http://urban.lvh.me:3000");
    expect(storefrontUrl("urban", "lvh.me:3000", null)).toBe("http://urban.lvh.me:3000");
    expect(storefrontUrl("urban", "lvh.me:3000", "ZQ!")).toBe("http://urban.lvh.me:3000");
    expect(storefrontHost("urban", undefined, "zqkod2")).toBe("urban-zqkod2");
  });

  it("round-trips: what is built is what the proxy parses", () => {
    const host = storefrontHost("urban-nest", "lvh.me:3000", "zqkod2");
    const label = storeSlugFromHost(host, "lvh.me:3000");
    expect(label).toBe("urban-nest-zqkod2");
    expect(splitStoreLabel(label!)).toEqual({ slug: "urban-nest", publicId: "zqkod2" });
  });

  it("accepts the longest store slug plus a public id as one host label", () => {
    const slug = "a".repeat(40);
    expect(storeSlugFromHost(`${slug}-zqkod2.lvh.me:3000`, "lvh.me:3000")).toBe(`${slug}-zqkod2`);
  });
});

describe("splitStoreLabel", () => {
  it.each([
    ["urban-nest-zqkod2", { slug: "urban-nest", publicId: "zqkod2" }],
    ["urban-abcde", { slug: "urban", publicId: "abcde" }],
    ["shop-12345678", { slug: "shop", publicId: "12345678" }],
  ])("%s", (label, expected) => expect(splitStoreLabel(label)).toEqual(expected));

  it.each(["urban", "urban-nest", "urban-abcd", "urban-abcdefghi", "-zqkod2", "a-zqkod2", "urban-ZQKOD2"])("%s is not slug + public id", (label) => {
    expect(splitStoreLabel(label)).toBeNull();
  });
});

describe("customDomainFromHost", () => {
  const root = "store-forge.com";
  it.each([
    ["www.electronics.com", "www.electronics.com"],
    ["ELECTRONICS.COM", "electronics.com"],
    ["www.electronics.com:443", "www.electronics.com"],
    ["shop.example.co.uk.", "shop.example.co.uk"],
    ["notstore-forge.com", "notstore-forge.com"], // a look-alike of the platform domain is still a customer's domain
    ["store-forge.com.evil.test", "store-forge.com.evil.test"],
  ])("%s is the customer domain %s", async (host, expected) => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost(host, root)).toBe(expected);
  });

  it.each(["store-forge.com", "www.store-forge.com", "urban-nest-zqkod2.store-forge.com", "STORE-FORGE.COM:443", "my-app-git-main.vercel.app", "localhost:3000", "127.0.0.1:3000", "x.localhost", "", "not a host"])(
    "%j is never a customer domain",
    async (host) => {
      const { customDomainFromHost } = await import("@/lib/tenant/host");
      expect(customDomainFromHost(host, root)).toBeNull();
    },
  );

  it("is never a customer domain without a root domain (single-host deployments), for the app's own host, or without a host", async () => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost("www.electronics.com", undefined)).toBeNull();
    expect(customDomainFromHost("www.electronics.com", "")).toBeNull();
    expect(customDomainFromHost("app.example.org", root, "app.example.org")).toBeNull();
    expect(customDomainFromHost(null, root)).toBeNull();
  });

  it("works with a root domain that has a port (local development)", async () => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost("lvh.me:3000", "lvh.me:3000")).toBeNull();
    expect(customDomainFromHost("shop.lvh.me:3000", "lvh.me:3000")).toBeNull();
    expect(customDomainFromHost("www.electronics.com", "lvh.me:3000")).toBe("www.electronics.com");
  });
});

describe("customDomainsEnabled", () => {
  it.each(["enabled", "ENABLED", "  enabled "])("%j turns custom domains on", async (value) => {
    const { customDomainsEnabled } = await import("@/lib/tenant/host");
    expect(customDomainsEnabled(value)).toBe(true);
  });

  it.each([undefined, null, "", "true", "1", "on", "disabled", "enabled-ish"])("%j leaves them off", async (value) => {
    const { customDomainsEnabled } = await import("@/lib/tenant/host");
    expect(customDomainsEnabled(value)).toBe(false);
  });
});

describe("customDomainFromHost without a root domain", () => {
  const on = { enabled: true };
  const APP = "store-forge-rouge.vercel.app";

  it.each([undefined, "", "  "])("is never a customer domain while the switch is off (root %j)", async (root) => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost("myspares.in", root, APP)).toBeNull();
    expect(customDomainFromHost("myspares.in", root, APP, {})).toBeNull();
    expect(customDomainFromHost("myspares.in", root, APP, { enabled: false })).toBeNull();
  });

  it.each([
    ["myspares.in", "myspares.in"],
    ["www.myspares.in", "www.myspares.in"],
    ["MYSPARES.IN:443", "myspares.in"],
    ["shop.example.co.uk.", "shop.example.co.uk"],
  ])("%s is the customer domain %s once the switch is on", async (host, expected) => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost(host, undefined, APP, on)).toBe(expected);
    expect(customDomainFromHost(host, "", APP, on)).toBe(expected);
  });

  it.each([
    "store-forge-rouge.vercel.app", // production
    "store-forge-git-feat-x-team.vercel.app", // branch alias
    "store-forge-abc123-team.vercel.app", // preview deployment
    "localhost:3000",
    "x.localhost:3000",
    "127.0.0.1:3000",
    "[::1]:3000",
    "lvh.me:3000",
    "urban-zqkod2.lvh.me:3000",
    "",
    "not a host",
    "singlelabel",
  ])("%j is never a customer domain, even with the switch on", async (host) => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost(host, undefined, APP, on)).toBeNull();
  });

  it("never treats the app's own host or a missing host as a customer domain", async () => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    expect(customDomainFromHost("app.example.org", undefined, "app.example.org", on)).toBeNull();
    expect(customDomainFromHost("APP.example.org:443", undefined, "app.example.org", on)).toBeNull();
    expect(customDomainFromHost(null, undefined, APP, on)).toBeNull();
    expect(customDomainFromHost(undefined, undefined, APP, on)).toBeNull();
  });

  it("changes nothing when a root domain is set: the root domain's rules apply either way", async () => {
    const { customDomainFromHost } = await import("@/lib/tenant/host");
    for (const options of [undefined, { enabled: false }, on]) {
      expect(customDomainFromHost("www.electronics.com", "store-forge.com", undefined, options)).toBe("www.electronics.com");
      expect(customDomainFromHost("store-forge.com", "store-forge.com", undefined, options)).toBeNull();
      expect(customDomainFromHost("urban-nest-zqkod2.store-forge.com", "store-forge.com", undefined, options)).toBeNull();
      expect(customDomainFromHost("lvh.me:3000", "lvh.me:3000", undefined, options)).toBeNull();
      expect(customDomainFromHost("shop.lvh.me:3000", "lvh.me:3000", undefined, options)).toBeNull();
    }
  });
});

describe("isCustomDomainAppPath", () => {
  it.each(["/login", "/login/", "/dashboard", "/dashboard/products", "/dashboard/stores/abc/domains", "/no-workspace"])("%s is the app on a custom domain", (path) => {
    expect(isCustomDomainAppPath(path)).toBe(true);
  });

  // The platform-only routes, and the hops that exist only to move a session between hosts, are never the app on a customer's domain.
  it.each(["/", "/products", "/admin", "/admin/organizations", "/signup", "/onboarding", "/auth/handoff", "/auth/open-store", "/auth/sign-out", "/account/login", "/loginx", "/dashboards", "/dashboard-evil", "/s/shop/dashboard", "//evil.test/dashboard"])(
    "%s is not (the storefront serves it, or nothing does)",
    (path) => {
      expect(isCustomDomainAppPath(path)).toBe(false);
    },
  );

  it("is a strict subset of what a generated store host serves as its app", () => {
    for (const path of ["/login", "/dashboard", "/dashboard/x", "/no-workspace", "/auth/handoff", "/auth/open-store", "/admin", "/products"]) {
      if (isCustomDomainAppPath(path)) expect(isSubdomainAppPath(path), path).toBe(true);
    }
    expect(isSubdomainAppPath("/auth/handoff")).toBe(true); // the generated host keeps them
  });
});
